# Scalable Real-Time Chat Application

A real-time chat application built with **Next.js, Node.js, TypeScript, Socket.IO, and Redis**, demonstrating horizontal scaling across multiple backend instances.

The application supports real-time messaging, Redis-based message persistence, message history retrieval, and cross-instance communication using the Socket.IO Redis Adapter.

## Key Features

- Real-time bidirectional communication using Socket.IO
- Multiple Node.js backend instances
- Horizontal scaling with the Socket.IO Redis Adapter
- Redis Pub/Sub for application-level message notifications
- Persistent chat history using Redis Lists
- Latest 100 messages retained in Redis
- Message validation (1–1000 characters)
- Socket.IO acknowledgement-based message responses
- Automatic client reconnection
- Graceful server shutdown and Redis connection cleanup
- TypeScript backend
- Turborepo and npm Workspaces monorepo

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js 16, React 19 |
| Backend | Node.js, TypeScript |
| Real-time communication | Socket.IO |
| Database / Cache | Redis |
| Horizontal scaling | Socket.IO Redis Adapter |
| Redis client | ioredis |
| Monorepo | Turborepo, npm Workspaces |
| Build tools | TypeScript, Next.js |

## Architecture

The application uses multiple Socket.IO server instances connected to a shared Redis deployment.

```mermaid
flowchart TB
    subgraph Clients["Frontend Clients"]
        C1["Browser Client 1"]
        C2["Browser Client 2"]
        C3["Browser Client 3"]
    end

    subgraph Backend["Node.js Socket.IO Instances"]
        S1["Server :8000"]
        S2["Server :8001"]
        S3["Server :8002"]
    end

    subgraph Redis["Shared Redis"]
        AD["Socket.IO Adapter Pub/Sub"]
        MSG["MESSAGES Channel"]
        DB[("chat:messages List")]
    end

    C1 <-->|Socket.IO| S1
    C2 <-->|Socket.IO| S2
    C3 <-->|Socket.IO| S3

    S1 <--> AD
    S2 <--> AD
    S3 <--> AD

    S1 --> MSG
    S2 --> MSG
    S3 --> MSG

    S1 --> DB
    S2 --> DB
    S3 --> DB
```

### Message Flow

1. A frontend client sends a message through the `event:message` Socket.IO event.
2. The connected backend validates the message.
3. The backend stores the message in the Redis List `chat:messages`.
4. The latest 100 messages are retained using Redis `LTRIM`.
5. The backend publishes a JSON message to the custom Redis `MESSAGES` channel.
6. Each backend instance subscribes to that channel for application-level logging.
7. The Socket.IO Redis Adapter coordinates the broadcast across connected Socket.IO instances.
8. All connected clients receive the message and update their React state.

**Important:** The custom `MESSAGES` channel and the Socket.IO Redis Adapter serve different purposes. The adapter coordinates cross-instance Socket.IO broadcasts.

## Project Structure

```text
.
├── apps/
│   ├── docs/                 # Documentation application
│   ├── web/                  # Next.js frontend
│   │   ├── app/
│   │   └── context/
│   │       └── SocketProvider.tsx
│   │
│   └── server/               # Node.js Socket.IO backend
│       ├── src/
│       │   ├── index.ts
│       │   └── services/
│       │       └── socket.ts
│       ├── .env.example
│       ├── package.json
│       └── tsconfig.json
│
├── packages/
│   ├── eslint-config/
│   ├── typescript-config/
│   └── ui/
│
├── package.json
├── package-lock.json
├── turbo.json
└── README.md
```

## Prerequisites

Install the following before running the project:

- Node.js 18 or later
- npm 11.11.1 or later
- Docker Desktop
- Git

Redis can run locally through Docker.

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/Latasharma26/Build-Scaleable-Realtime-Chat-App-with-NextJS-and-NodeJS-.git

cd Build-Scaleable-Realtime-Chat-App-with-NextJS-and-NodeJS-
```

### 2. Install dependencies

Run from the project root:

```bash
npm install
```

### 3. Start Redis

If the Redis container already exists:

```bash
docker start redis
```

Otherwise, create a new Redis container:

```bash
docker run -d --name redis -p 6379:6379 redis:7-alpine
```

Verify Redis:

```bash
docker ps
```

### 4. Configure environment variables

Copy the backend environment template.

**Windows PowerShell:**

```powershell
Copy-Item apps/server/.env.example apps/server/.env
```

**Linux / macOS:**

```bash
cp apps/server/.env.example apps/server/.env
```

Default configuration:

```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_USERNAME=default
REDIS_PASSWORD=
PORT=8000
```

For a local Redis instance without authentication, keep the password empty.

For a secured Redis deployment, configure the appropriate username and password.

Optional CORS configuration:

```env
CORS_ORIGIN=http://localhost:3000
```

For multiple frontend origins, provide comma-separated values.

Never commit real credentials or `.env` files to GitHub.

### 5. Run the complete monorepo

From the project root:

```bash
npm run dev
```

Turborepo starts the development applications.

| Application | URL |
|---|---|
| Chat frontend | http://localhost:3000 |
| Documentation | http://localhost:3001 |
| Socket.IO backend | http://localhost:8000 |

### 6. Run applications separately

You can also start each application in a separate terminal.

Frontend:

```bash
npm run dev --workspace=web
```

Documentation:

```bash
npm run dev --workspace=docs
```

Backend:

```bash
npm run dev --workspace=server
```

## Running Multiple Backend Instances

To demonstrate horizontal scaling, start multiple backend instances using separate terminals.

**Terminal 1 — Port 8000**

```powershell
npm run build --workspace=server
npm run start --workspace=server
```

**Terminal 2 — Port 8001**

```powershell
$env:PORT=8001
npm run start --workspace=server
```

**Terminal 3 — Port 8002**

```powershell
$env:PORT=8002
npm run start --workspace=server
```

Build the backend once before starting the instances. Each instance then runs the compiled server on a distinct port and connects to the same Redis deployment.

Open the frontend in three browser tabs:

```text
http://localhost:3000/?server=8000

http://localhost:3000/?server=8001

http://localhost:3000/?server=8002
```

Send a message from any tab.

All connected clients should receive the message, regardless of which backend instance they are connected to.

> For production deployments, configure an appropriate load balancer, session affinity when required by the transport configuration, secure Redis connectivity, authentication, and monitoring.

## Socket.IO Events

### Client to Server

| Event | Payload | Purpose |
|---|---|---|
| `event:message` | `{ message: string, senderId: string }` | Send a chat message |
| `event:history` | No payload | Request previous messages |

### Server to Client

| Event | Payload | Purpose |
|---|---|---|
| `event:message` | `{ message, createdAt, senderId }` | Receive a chat message |

### Message Acknowledgement

The server acknowledges message processing:

Successful response:

```json
{
  "success": true
}
```

Failed response:

```json
{
  "success": false,
  "error": "Invalid message"
}
```

Messages must contain between 1 and 1000 non-whitespace characters.

## Redis Implementation

### 1. Redis Clients

The backend uses four separate Redis connections:

| Client | Responsibility |
|---|---|
| `pub` | Socket.IO adapter publisher |
| `sub` | Socket.IO adapter subscriber |
| `dataClient` | Message persistence and publishing |
| `messageSub` | Custom application-level Pub/Sub subscription |

### 2. Redis Pub/Sub

The application publishes messages to the `MESSAGES` channel.

```typescript
await dataClient.publish(
    "MESSAGES",
    JSON.stringify(chatMessage)
);
```

Every backend instance subscribes to the channel and logs incoming messages.

### 3. Message Persistence

Messages are stored in a Redis List:

```text
chat:messages
```

The backend uses:

- `LPUSH` to store new messages.
- `LTRIM` to retain only the latest 100 messages.
- `LRANGE` to retrieve message history.

Messages include a timestamp:

```json
{
  "message": "Hello from Socket.IO",
  "createdAt": "2026-12-05T10:00:00.000Z",
  "senderId": "browser-session-id"
}
```

### 4. Socket.IO Redis Adapter

The adapter is initialized using:

```typescript
io.adapter(createAdapter(pub, sub));
```

It allows multiple Socket.IO server instances to coordinate broadcasts through Redis.

## Build and Production Commands

Build the backend:

```bash
npm run build --workspace=server
```

Build the frontend:

```bash
npm run build --workspace=web
```

Build all configured monorepo applications:

```bash
npm run build
```

Run the compiled backend:

```bash
npm start --workspace=server
```

## Testing and Verification

The following scenarios have been tested:

| Test | Result |
|---|---|
| Backend TypeScript compilation | Passed |
| Frontend production build | Passed |
| Redis client initialization | Passed |
| Three backend instances | Passed |
| Socket.IO cross-instance broadcasting | Passed |
| Redis message history retrieval | Passed |
| 100-message history limit | Passed |
| Message validation | Passed |
| Backend reconnection testing | Passed |
| Graceful shutdown | Passed |
| Port conflict handling | Passed |


### Application Interface

![Architecture Diagram](docs/images/mermaid-diagram.png)
### Multi-Instance Communication

![Application Interface](docs/images/image.png)

## Key Learnings

- Building real-time applications using Socket.IO.
- Managing connections using React Context.
- Structuring applications with Turborepo and npm Workspaces.
- Implementing Redis Pub/Sub.
- Using the Socket.IO Redis Adapter for horizontal scaling.
- Persisting recent chat messages using Redis Lists.
- Managing multiple backend instances.
- Implementing input validation and acknowledgement-based communication.
- Handling graceful shutdown and Redis connection cleanup.
- Testing distributed real-time communication.

## Interview Explanation

I developed a real-time chat application using Next.js, Node.js, TypeScript, Socket.IO, and Redis.

The frontend communicates with the backend using Socket.IO events. The chat UI aligns my messages on the right and messages from other browser sessions on the left using a session-scoped sender ID. The backend validates messages, stores recent messages in Redis, and broadcasts them to connected clients.

To support horizontal scaling, I integrated the Socket.IO Redis Adapter so multiple backend instances can coordinate real-time broadcasts through a shared Redis deployment.

I also implemented a separate Redis Pub/Sub channel for application-level message notifications and Redis List-based message history, retaining the latest 100 messages.

I verified the implementation by running three backend instances on different ports and testing message broadcasting between connected clients.

## Repository

GitHub: https://github.com/Latasharma26/Build-Scaleable-Realtime-Chat-App-with-NextJS-and-NodeJS-
