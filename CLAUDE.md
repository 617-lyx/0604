# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Anonymous WebSocket Chat** — a serverless, single-channel, anonymous real-time chat room. React + TypeScript frontend hosted on GitHub Pages; Python 3.12 Lambda backend on AWS, managed with AWS SAM.

Repository: `git@github.com:samsonchen/ai_course_2.git`

## Repository Structure (to create)

```
ai_course_2/
├── template.yaml                   # AWS SAM template (IaC for all AWS resources)
├── lambda/
│   ├── connect/connect.py          # $connect route handler
│   ├── disconnect/disconnect.py    # $disconnect route handler
│   └── send_message/send_message.py# sendMessage route handler
├── webui/                          # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── App.tsx                 # Root: routes between JoinScreen and ChatScreen
│   │   ├── main.tsx
│   │   ├── config.ts               # VITE_WS_ENDPOINT env var
│   │   ├── types/index.ts          # ChatMessage, SystemEvent, AppState interfaces
│   │   ├── hooks/useWebSocket.ts   # WebSocket lifecycle + reconnection logic
│   │   └── components/             # JoinScreen, ChatScreen, MessageList, MessageItem, MessageInput, StatusIndicator
│   ├── vite.config.ts              # base: '/ai_course_2/' for GitHub Pages
│   └── package.json
├── events/                         # SAM local test event JSON files
└── documents/                      # Design/spec docs (read-only reference)
```

## Commands

### Frontend (`webui/`)

```bash
cd webui && npm install       # install dependencies
npm run dev                   # dev server at http://localhost:5173
npm run build                 # production build → webui/dist/
```

For local dev, create `webui/.env.local`:
```
VITE_WS_ENDPOINT=wss://{api-id}.execute-api.{region}.amazonaws.com/prod
```

### Backend (AWS SAM)

```bash
# Verify tooling
aws --version && sam --version && aws sts get-caller-identity

# Validate template
sam validate --template template.yaml

# Build
sam build

# First-time deploy (interactive — human must run this)
sam deploy --guided
# Stack name: anonymous-chat | Region: us-west-2 | Save to samconfig.toml: Y

# Subsequent deploys
sam deploy --no-confirm-changeset

# Get WebSocket endpoint after deploy
aws cloudformation describe-stacks \
  --stack-name anonymous-chat \
  --query "Stacks[0].Outputs[?OutputKey=='WebSocketUrl'].OutputValue" \
  --output text

# Tail Lambda logs
sam logs -n ConnectFunction --stack-name anonymous-chat --tail
sam logs -n SendMessageFunction --stack-name anonymous-chat --tail

# Teardown
sam delete --stack-name anonymous-chat --no-prompts
```

### Local Lambda testing (SAM local)

```bash
# Start DynamoDB Local
docker run -p 8000:8000 amazon/dynamodb-local

# Create table locally
aws dynamodb create-table \
  --table-name ChatConnections \
  --attribute-definitions AttributeName=connectionId,AttributeType=S \
  --key-schema AttributeName=connectionId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --endpoint-url http://localhost:8000

# Invoke a single function
sam local invoke ConnectFunction -e events/connect_valid.json
sam local invoke DisconnectFunction -e events/disconnect_valid.json
sam local invoke SendMessageFunction -e events/send_valid.json
```

### Live WebSocket testing

```bash
npm install -g wscat
wscat -c "wss://{api-id}.execute-api.{region}.amazonaws.com/prod?callsign=TestUser"
# Then send: {"action":"sendMessage","text":"hello"}
```

### Post-deployment verification

```bash
aws cloudformation describe-stacks --stack-name anonymous-chat \
  --query "Stacks[0].StackStatus" --output text   # → CREATE_COMPLETE
aws dynamodb describe-table --table-name ChatConnections \
  --query "Table.TableStatus" --output text        # → ACTIVE
aws dynamodb scan --table-name ChatConnections
```

## Architecture

### Data flow

1. **Connect:** Browser opens `wss://…?callsign=CoolDog` → API Gateway `$connect` → Lambda stores `{connectionId, callsign, connectedAt}` in DynamoDB `ChatConnections` table → broadcasts `user_joined` system event to all existing connections.
2. **Send message:** Browser sends `{"action":"sendMessage","text":"…"}` → `sendMessage` Lambda fetches sender callsign from DynamoDB by `connectionId` (not from body — prevents spoofing) → scans all connections → `PostToConnection` fan-out to every client. On `GoneException` (410), the stale connection is deleted inline.
3. **Disconnect:** API Gateway `$disconnect` → Lambda reads callsign, deletes record, broadcasts `user_left`.

### API Gateway routing

Route selection expression: `$request.body.action`

| Route | Lambda | Key behavior |
|-------|--------|-------------|
| `$connect` | `connect.handler` | Non-200 response rejects the handshake |
| `$disconnect` | `disconnect.handler` | Response is informational only; connection already closed |
| `sendMessage` | `send_message.handler` | Sender receives their own message (simplifies frontend) |

### DynamoDB

Single table `ChatConnections`, PK = `connectionId` (String). No GSI. Only three access patterns: PutItem (connect), DeleteItem (disconnect), Scan (broadcast). The Scan approach is acceptable for demo scale; paginate via `LastEvaluatedKey` for tables that may exceed 1 MB.

### Lambda environment variables

`TABLE_NAME` — injected automatically by SAM via `!Ref ConnectionsTable`. No manual config needed.

### `apigatewaymanagementapi` client

The boto3 client for `PostToConnection` **cannot** be a module-level constant — the `endpoint_url` (`https://{domainName}/{stage}`) is only known at runtime from the event. Create it inside the handler.

### Frontend WebSocket hook

`useWebSocket.ts` manages the full connection lifecycle:
- Connects with `?callsign=…` query param
- Reconnection: 2 s → 4 s → 8 s → max 30 s exponential backoff; after 5 failures show manual reconnect button
- Incoming frames are typed as `ServerMessage = ChatMessage | SystemEvent` (discriminated on `type` field)

### Vite / GitHub Pages

`vite.config.ts` must set `base: '/ai_course_2/'` to match the GitHub repo name so asset paths resolve correctly on GitHub Pages.

## Callsign validation

Applied in both Lambda (`$connect`) and frontend (Join Screen):
- Pattern: `^[a-zA-Z0-9_]{1,20}$`
- Max 20 characters, alphanumeric and underscores only

## What Claude Code can and cannot do

| Task | Who does it |
|------|------------|
| `sam validate`, `sam build`, `sam deploy --no-confirm-changeset` | Claude Code |
| First-time `sam deploy --guided` (interactive) | Human |
| `aws configure` / credential setup | Human |
| GitHub Pages settings (repo → Settings → Pages) | Human |
