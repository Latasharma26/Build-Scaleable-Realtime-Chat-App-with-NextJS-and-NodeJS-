import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";

const pub = new Redis({
    lazyConnect: true,
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
});
const sub = new Redis(
    {
    lazyConnect: true,
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
}
);
const dataClient = new Redis({
    lazyConnect: true,
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
});
const messageSub = new Redis({
    lazyConnect: true,
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
});

dataClient.on("error", (error) => {
    console.error("Redis data client error:", error);
});

class SocketService {
    private _io: Server;

    constructor() {
        console.log("Socket Service Initialized");
        this._io = new Server({
            cors: {
                allowedHeaders: ['*'],
                origin: '*',
            }
        });
    }

public async initListeners() {
    console.log("Initializing socket listeners...");
    const io = this._io;
    await Promise.all([
        pub.connect(),
        sub.connect(),
        dataClient.connect(),
        messageSub.connect(),
    ]);
    messageSub.on("message", (channel, payload) => {
        if (channel === "MESSAGES") {
            console.log(
                `Redis message received on port ${process.env.PORT || "8000"}:`,
                JSON.parse(payload),
            );
        }
    });
    await messageSub.subscribe("MESSAGES");
    console.log("Subscribed to Redis channel: MESSAGES");
    io.adapter(createAdapter(pub, sub));
    console.log(
        `Redis connected at ${process.env.REDIS_HOST || "localhost"}:${process.env.REDIS_PORT || "6379"}`,
    );

    io.on("connection", async (socket) => {
        console.log(`Socket connected: ${socket.id}`);

        socket.on("event:message", async ({ message }: { message: string }) => {
            console.log(`Received message: ${message}`);
            await dataClient.lpush(
                "chat:messages",
                JSON.stringify({ message, createdAt: new Date().toISOString() }),
            );
            await dataClient.ltrim("chat:messages", 0, 99);
            await dataClient.publish("MESSAGES", JSON.stringify({ message }));
            console.log("Saved message in Redis key: chat:messages");
            console.log("Published message to Redis channel: MESSAGES");
            io.emit("event:message", { message });
        });
    });

}

    get io() {
        return this._io;
    }
}

export default SocketService;