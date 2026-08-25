# Scaling Up WebSockets

## Project Overview

This project is a real-time chat application built to understand WebSockets, Socket.IO, Redis Pub/Sub, React state management, and horizontal scaling.

The application uses multiple backend Socket.IO servers. Redis provides the shared communication layer between those servers.

## Tech Stack

- Next.js and React
- Node.js and TypeScript
- Socket.IO
- Redis / Valkey
- Redis Insight
- TurboRepo
- npm Workspaces

## Project Structure

```text
scaleable-chat/
├── apps/
│   ├── docs/                 # Documentation Next.js app
│   ├── web/                  # Chat frontend
│   │   ├── app/page.tsx
│   │   └── context/SocketProvider.tsx
│   └── server/               # Node.js Socket.IO server
│       ├── src/index.ts
│       ├── src/services/socket.ts
│       ├── tsconfig.json
│       └── package.json
├── packages/
│   ├── eslint-config/
│   ├── typescript-config/
│   └── ui/
├── package.json
├── turbo.json
└── package-lock.json
```

## 1. TurboRepo and Workspaces

TurboRepo manages the monorepo. A monorepo keeps multiple applications and shared packages in one repository.

The root `package.json` contains these workspaces:

```json
{
  "workspaces": [
    "apps/*",
    "packages/*"
  ]
}
```

Install a dependency only for a workspace:

```powershell
npm install socket.io --workspace=server
npm install socket.io-client --workspace=web
npm install ioredis dotenv --workspace=server
npm install "@socket.io/redis-adapter" --workspace=server
```

## 2. Run the Project

Run the complete monorepo from the root directory:

```powershell
cd "C:\Users\vansh\Desktop\New folder\Scaleup websockets\scaleable-chat"
npm.cmd run dev
```

The applications use these ports:

```text
Web frontend:  http://localhost:3000
Docs:          http://localhost:3001
Socket server: http://localhost:8000
```

To run a backend instance separately:

```powershell
cd apps/server
$env:PORT="8001"
npm start
```

Open another terminal for a second instance:

```powershell
cd apps/server
$env:PORT="8002"
npm start
```

Only run one process per port. `EADDRINUSE` means another process is already using that port.

## 3. TypeScript Backend

The backend uses `apps/server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist",
    "module": "CommonJS",
    "target": "ES2020",
    "strict": true
  },
  "include": ["src/**/*.ts"]
}
```

Build and run the server:

```powershell
npm run build --workspace server
npm start --workspace server
```

Development mode watches TypeScript files and restarts the compiled server:

```powershell
npm run dev --workspace server
```

Flow:

```text
src/index.ts -> TypeScript compiler -> dist/index.js -> Node.js server
```

## 4. HTTP and Socket.IO Server

`apps/server/src/index.ts` creates an HTTP server, initializes the Socket.IO service, attaches Socket.IO, and starts listening on `PORT` or `8000`.

`apps/server/src/services/socket.ts` creates the Socket.IO `Server` instance. The `initListeners()` method is called from `index.ts` before the HTTP server starts accepting connections.

When a client connects:

```ts
io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.id}`);
});
```

Each connection receives a unique `socket.id`.

## 5. Socket Events

The frontend emits this event:

```ts
socket.emit("event:message", {
    message: "Hello Server"
});
```

The backend listens for the same event:

```ts
socket.on("event:message", async ({ message }) => {
    console.log(`Received message: ${message}`);
});
```

The event name and payload shape must match on both sides.

## 6. Frontend Socket Context

`apps/web/context/SocketProvider.tsx` keeps the Socket.IO connection in a React Context. The provider exposes:

- `sendMessage(message)`
- `messages`

The `useSocket()` custom hook allows child components to access the context:

```ts
const { sendMessage, messages } = useSocket();
```

The Socket.IO client is created in `useEffect()` and disconnected during cleanup. Received messages are stored in React state:

```ts
setMessages((previousMessages) => [
    ...previousMessages,
    message,
]);
```

The page displays messages using `.map()`.

## 7. Redis Configuration

Create `apps/server/.env` with the Redis credentials:

```env
REDIS_HOST=your-redis-host
REDIS_PORT=23255
REDIS_USERNAME=default
REDIS_PASSWORD=your-redis-password
PORT=8000
```

Environment variables are loaded with:

```ts
import "dotenv/config";
```

Never commit `.env` to GitHub. The repository includes `.env.example` as a safe template.

## 8. Redis Clients

The backend uses separate Redis connections for their different purposes:

- `pub` and `sub`: Socket.IO Redis adapter
- `dataClient`: message storage and publishing
- `messageSub`: application-level `MESSAGES` subscription

The clients connect before Socket.IO starts:

```ts
await Promise.all([
    pub.connect(),
    sub.connect(),
    dataClient.connect(),
    messageSub.connect(),
]);
```

## 9. Redis Pub/Sub

The application publishes readable JSON messages on the `MESSAGES` channel:

```ts
await dataClient.publish(
    "MESSAGES",
    JSON.stringify({ message }),
);
```

Every backend subscribes to that channel:

```ts
await messageSub.subscribe("MESSAGES");
```

When a message arrives, each server logs it:

```text
Redis message received on port 8002: { message: 'Hello' }
```

Flow:

```text
Server 8001 -> Redis MESSAGES channel -> Server 8002
```

## 10. Redis Message Storage

Redis Pub/Sub does not permanently store messages, so the application also saves recent messages in a Redis list:

```ts
await dataClient.lpush(
    "chat:messages",
    JSON.stringify({
        message,
        createdAt: new Date().toISOString(),
    }),
);

await dataClient.ltrim("chat:messages", 0, 99);
```

The `chat:messages` key keeps the latest 100 messages. Redis Insight shows these entries as readable JSON.

## 11. Socket.IO Redis Adapter

The Socket.IO Redis adapter synchronizes Socket.IO server instances:

```ts
io.adapter(createAdapter(pub, sub));
```

This is separate from the application `MESSAGES` channel. The adapter uses internal Redis packets to coordinate Socket.IO servers. Redis Insight may display channels such as `socket.io#/#` in binary-looking format. Those are internal adapter packets, not corrupted application data.

## 12. Complete Message Flow

```text
User at localhost:3000
        |
        v
Socket.IO client
        |
        v
Server 8001 receives event:message
        |
        +--> Redis chat:messages list
        |
        +--> Redis MESSAGES Pub/Sub channel
                     |
                     v
              Server 8002 receives message
        |
        v
Socket.IO broadcasts to connected clients
        |
        v
React state updates and the UI displays the message
```

## 13. Testing Multiple Servers

1. Start Server 8001.
2. Start Server 8002 in a second terminal.
3. Ensure the frontend connects to the intended backend port.
4. Open `http://localhost:3000`.
5. Subscribe to `MESSAGES` in Redis Insight.
6. Send a message from the browser.

Expected output on Server 8001:

```text
Received message: hello
Published message to Redis channel: MESSAGES
```

Expected output on Server 8002:

```text
Redis message received on port 8002: { message: 'hello' }
```

Expected Redis Pub/Sub message:

```json
{"message":"hello"}
```

Expected Redis list entry in `chat:messages`:

```json
{"message":"hello","createdAt":"2026-08-25T10:00:00.000Z"}
```

## 14. Horizontal Scaling

Horizontal scaling means running multiple backend instances instead of depending on one server:

```text
                 Load Balancer
                 /     |      \
                v      v       v
           Server 1  Server 2  Server 3
                \      |      /
                       Redis
```

If a client connected to Server 8001 sends a message, Redis allows the other Socket.IO servers to participate in the same real-time system.

In production, a load balancer, sticky-session strategy when required, secure Redis credentials, authentication, validation, and monitoring should also be configured.

## 15. Interview Explanation

> I built a real-time chat application using Next.js, Node.js, Socket.IO, Redis, and TurboRepo. The frontend connects through a React SocketProvider and sends messages using Socket.IO events. The backend receives and broadcasts those events. I then added Redis Pub/Sub and the Socket.IO Redis adapter so multiple backend instances can communicate through a shared Redis layer. Recent messages are also stored in Redis. I tested the system with backend servers running on different ports to understand horizontal scaling.

## What I Learned

- Monorepo management with TurboRepo and npm Workspaces
- Next.js client components and React Context
- Socket.IO connections, events, broadcasting, and cleanup
- TypeScript backend compilation and watch mode
- Redis Pub/Sub and Redis list storage
- Socket.IO Redis adapter internals
- Multi-server communication and horizontal scaling
- Debugging real-time applications with Redis Insight
