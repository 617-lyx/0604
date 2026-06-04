import json
import logging
import os
import re
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

CALLSIGN_RE = re.compile(r'^[a-zA-Z0-9_]{1,20}$')
TABLE_NAME = os.environ['TABLE_NAME']
DYNAMODB_ENDPOINT = os.environ.get('DYNAMODB_ENDPOINT')


def _table():
    kwargs = {'endpoint_url': DYNAMODB_ENDPOINT} if DYNAMODB_ENDPOINT else {}
    return boto3.resource('dynamodb', **kwargs).Table(TABLE_NAME)


def _apigw_client(domain, stage):
    return boto3.client(
        'apigatewaymanagementapi',
        endpoint_url=f'https://{domain}/{stage}',
    )


def _broadcast(table, apigw, exclude_id, payload_bytes):
    """Fan-out payload to all connections except exclude_id."""
    try:
        resp = table.scan(ProjectionExpression='connectionId')
        connections = resp.get('Items', [])
    except ClientError as e:
        logger.error(f'Scan failed during broadcast: {e}')
        return

    for conn in connections:
        cid = conn['connectionId']
        if cid == exclude_id:
            continue
        try:
            apigw.post_to_connection(ConnectionId=cid, Data=payload_bytes)
        except apigw.exceptions.GoneException:
            try:
                table.delete_item(Key={'connectionId': cid})
            except ClientError:
                pass
        except Exception as e:
            logger.error(f'Failed to send to {cid}: {e}')


def handler(event, context):
    ctx = event.get('requestContext', {})
    connection_id = ctx['connectionId']
    domain = ctx.get('domainName', '')
    stage = ctx.get('stage', '')

    qs = event.get('queryStringParameters') or {}
    callsign = qs.get('callsign', '').strip()

    if not callsign or not CALLSIGN_RE.match(callsign):
        return {'statusCode': 400, 'body': 'Invalid or missing callsign'}

    table = _table()

    # Scan existing connections BEFORE writing ours to exclude self from broadcast
    try:
        existing = table.scan(ProjectionExpression='connectionId').get('Items', [])
    except ClientError as e:
        logger.error(f'Pre-connect scan failed: {e}')
        existing = []

    try:
        table.put_item(Item={
            'connectionId': connection_id,
            'callsign': callsign,
            'connectedAt': datetime.now(timezone.utc).isoformat(),
        })
    except ClientError as e:
        logger.error(f'put_item failed: {e}')
        return {'statusCode': 500, 'body': 'Internal server error'}

    # Broadcast user_joined to pre-existing connections (not to the new user)
    if existing and domain:
        payload = json.dumps({
            'type': 'system',
            'event': 'user_joined',
            'callsign': callsign,
            'timestamp': datetime.utcnow().isoformat() + 'Z',
        }).encode('utf-8')
        apigw = _apigw_client(domain, stage)
        for conn in existing:
            cid = conn['connectionId']
            try:
                apigw.post_to_connection(ConnectionId=cid, Data=payload)
            except apigw.exceptions.GoneException:
                try:
                    table.delete_item(Key={'connectionId': cid})
                except ClientError:
                    pass
            except Exception as e:
                logger.error(f'Failed to send join event to {cid}: {e}')

    return {'statusCode': 200, 'body': 'Connected'}
