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


def _table():
    kwargs = {'endpoint_url': DYNAMODB_ENDPOINT} if DYNAMODB_ENDPOINT else {}
    return boto3.resource('dynamodb', **kwargs).Table(TABLE_NAME)


def _apigw_client(domain, stage):
    return boto3.client(
        'apigatewaymanagementapi',
        endpoint_url=f'https://{domain}/{stage}',
    )


def handler(event, context):
    ctx = event.get('requestContext', {})
    connection_id = ctx['connectionId']
    domain = ctx.get('domainName', '')
    stage = ctx.get('stage', '')

    table = _table()

    # Read callsign before deletion so we can broadcast user_left
    try:
        resp = table.get_item(Key={'connectionId': connection_id})
        callsign = resp.get('Item', {}).get('callsign', 'unknown')
    except ClientError as e:
        logger.error(f'get_item failed: {e}')
        callsign = 'unknown'

    try:
        table.delete_item(Key={'connectionId': connection_id})
    except ClientError as e:
        logger.error(f'delete_item failed: {e}')
        return {'statusCode': 500, 'body': 'Internal server error'}

    # Broadcast user_left to remaining connections (best-effort)
    if domain:
        try:
            connections = table.scan(ProjectionExpression='connectionId').get('Items', [])
        except ClientError as e:
            logger.error(f'Scan failed during disconnect broadcast: {e}')
            connections = []

        if connections:
            payload = json.dumps({
                'type': 'system',
                'event': 'user_left',
                'callsign': callsign,
                'timestamp': datetime.utcnow().isoformat() + 'Z',
            }).encode('utf-8')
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
                    logger.error(f'Failed to send leave event to {cid}: {e}')

    return {'statusCode': 200, 'body': 'Disconnected'}
