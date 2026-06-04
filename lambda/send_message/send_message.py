import json
import logging
import os
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

TABLE_NAME = os.environ['TABLE_NAME']
DYNAMODB_ENDPOINT = os.environ.get('DYNAMODB_ENDPOINT')
MAX_TEXT_LEN = 1000


def _table():
    kwargs = {'endpoint_url': DYNAMODB_ENDPOINT} if DYNAMODB_ENDPOINT else {}
    return boto3.resource('dynamodb', **kwargs).Table(TABLE_NAME)


def _apigw_client(domain, stage):
    # Must be created at runtime — endpoint_url is only known from the event
    return boto3.client(
        'apigatewaymanagementapi',
        endpoint_url=f'https://{domain}/{stage}',
    )


def _scan_all_connections(table):
    """Paginated scan returning all connectionId values."""
    connections = []
    kwargs = {'ProjectionExpression': 'connectionId'}
    while True:
        resp = table.scan(**kwargs)
        connections.extend(resp.get('Items', []))
        if 'LastEvaluatedKey' not in resp:
            break
        kwargs['ExclusiveStartKey'] = resp['LastEvaluatedKey']
    return connections


def handler(event, context):
    ctx = event.get('requestContext', {})
    connection_id = ctx['connectionId']
    domain = ctx.get('domainName', '')
    stage = ctx.get('stage', '')

    # Parse and validate body
    try:
        body = json.loads(event.get('body') or '{}')
    except (json.JSONDecodeError, TypeError):
        return {'statusCode': 400, 'body': 'Invalid JSON body'}

    text = body.get('text', '')
    if not isinstance(text, str) or not text.strip():
        return {'statusCode': 400, 'body': 'Missing or invalid text'}
    if len(text) > MAX_TEXT_LEN:
        return {'statusCode': 400, 'body': f'Text exceeds {MAX_TEXT_LEN} characters'}

    table = _table()

    # Retrieve sender's callsign from DynamoDB (prevents spoofing — not trusted from body)
    try:
        resp = table.get_item(Key={'connectionId': connection_id})
        sender = resp.get('Item')
    except ClientError as e:
        logger.error(f'get_item failed: {e}')
        return {'statusCode': 500, 'body': 'Internal server error'}

    if not sender:
        return {'statusCode': 400, 'body': 'Unknown sender'}

    callsign = sender['callsign']

    payload = json.dumps({
        'type': 'message',
        'callsign': callsign,
        'text': text,
        'timestamp': datetime.utcnow().isoformat() + 'Z',
    }).encode('utf-8')

    # Scan all connections (paginated)
    try:
        connections = _scan_all_connections(table)
    except ClientError as e:
        logger.error(f'DynamoDB scan failed: {e}')
        return {'statusCode': 500, 'body': 'Internal server error'}

    apigw = _apigw_client(domain, stage)

    for conn in connections:
        cid = conn['connectionId']
        try:
            apigw.post_to_connection(ConnectionId=cid, Data=payload)
        except apigw.exceptions.GoneException:
            try:
                table.delete_item(Key={'connectionId': cid})
            except ClientError:
                pass
        except Exception as e:
            logger.error(f'Failed to send to {cid}: {e}')

    return {'statusCode': 200, 'body': 'Message sent'}
