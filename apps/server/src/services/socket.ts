
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";

const redisConfig = {
    lazyConnect: true,
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
};

const pub = new Redis(redisConfig);
const sub = new Redis(redisConfig);
const dataClient = new Redis(redisConfig);
const messageSub = new Redis(redisConfig);

const redisClients = [pub, sub, dataClient, messageSub];

// Redis error handlers
pub.on("error", (error) => {
    console.error("Redis publisher error:", error);
});

sub.on("error", (error) => {
    console.error("Redis subscriber error:", error);
});

dataClient.on("error", (error) => {
    console.error("Redis data client error:", error);
});

messageSub.on("error", (error) => {
    console.error("Redis message subscriber error:", error);
});

interface ChatMessage {
    message: string;
    createdAt: string;
    senderId?: string;
}

interface MessagePayload {
    message: string;
    senderId?: string;
}

interface MessageResponse {
    success: boolean;
    error?: string;
}

interface HistoryResponse {
    success: boolean;
    messages?: ChatMessage[];
    error?: string;
}

function validateMessage(payload: unknown): string | null {
    if (
        typeof payload !== "object" ||
        payload === null ||
        !("message" in payload)
    ) {
        return null;
    }

    const message = (payload as MessagePayload).message;

    if (typeof message !== "string") {
        return null;
    }

    const trimmedMessage = message.trim();

    if (!trimmedMessage || trimmedMessage.length > 1000) {
        return null;
    }

    return trimmedMessage;
}

async function closeRedisClients() {
    await Promise.allSettled(
        redisClients.map(async (client) => {
            if (client.status === "ready") {
                await client.quit();
            } else if (client.status !== "end") {
                client.disconnect();
            }
        }),
    );

    console.log("All Redis clients disconnected.");
}

class SocketService {
    private _io: Server;

    constructor() {
        console.log("Socket Service Initialized");

        const allowedOrigins = (
            process.env.CORS_ORIGIN || "http://localhost:3000"
        )
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean);

        this._io = new Server({
            cors: {
                origin: allowedOrigins,
                methods: ["GET", "POST"],
            },
        });
    }

    public async initListeners() {
        console.log("Initializing socket listeners...");

        const io = this._io;

        try {
            // Connect Redis clients
            await Promise.all(redisClients.map((client) => client.connect()));

            console.log("All Redis clients connected");

            // Custom Redis Pub/Sub listener
            messageSub.on("message", (channel, payload) => {
                if (channel === "MESSAGES") {
                    try {
                        console.log(
                            `Redis message received on port ${process.env.PORT || "8000"}:`,
                            JSON.parse(payload),
                        );
                    } catch (error) {
                        console.error("Invalid Redis message payload:", error);
                    }
                }
            });

            await messageSub.subscribe("MESSAGES");

            console.log("Subscribed to Redis channel: MESSAGES");

            // Socket.IO Redis adapter
            io.adapter(createAdapter(pub, sub));

            console.log(
                `Redis connected at ${process.env.REDIS_HOST || "localhost"}:${process.env.REDIS_PORT || "6379"}`,
            );

            // Socket connection listener
            io.on("connection", (socket) => {
                console.log(`Socket connected: ${socket.id}`);

                socket.on(
                    "event:message",
                    async (
                        payload: unknown,
                        acknowledge?: (response: MessageResponse) => void,
                    ) => {
                        try {
                            const message = validateMessage(payload);

                            if (!message) {
                                acknowledge?.({
                                    success: false,
                                    error: "Invalid message. Message must contain 1-1000 characters.",
                                });
                                return;
                            }

                            const payloadSenderId =
                                typeof payload === "object" &&
                                payload !== null &&
                                "senderId" in payload &&
                                typeof payload.senderId === "string" &&
                                payload.senderId.length > 0 &&
                                payload.senderId.length <= 128
                                    ? payload.senderId
                                    : socket.id;

                            const chatMessage: ChatMessage = {
                                message,
                                createdAt: new Date().toISOString(),
                                senderId: payloadSenderId,
                            };

                            await dataClient.lpush(
                                "chat:messages",
                                JSON.stringify(chatMessage),
                            );

                            await dataClient.ltrim("chat:messages", 0, 99);

                            try {
                                await dataClient.publish(
                                    "MESSAGES",
                                    JSON.stringify(chatMessage),
                                );
                            } catch (error) {
                                console.error("Redis publish failed:", error);
                            }

                            io.emit("event:message", chatMessage);

                            console.log("Message saved and broadcast:", message);

                            acknowledge?.({
                                success: true,
                            });
                        } catch (error) {
                            console.error("Message processing failed:", error);

                            acknowledge?.({
                                success: false,
                                error: "Unable to process message",
                            });
                        }
                    },
                );

                socket.on(
                    "event:history",
                    async (
                        acknowledge?: (response: HistoryResponse) => void,
                    ) => {
                        try {
                            const messages = await dataClient.lrange(
                                "chat:messages",
                                0,
                                99,
                            );

                            const history: ChatMessage[] = messages
                                .map((item) => JSON.parse(item) as ChatMessage)
                                .reverse();

                            acknowledge?.({
                                success: true,
                                messages: history,
                            });

                            console.log(
                                `Sent ${history.length} previous messages to ${socket.id}`,
                            );
                        } catch (error) {
                            console.error(
                                "Message history retrieval failed:",
                                error,
                            );

                            acknowledge?.({
                                success: false,
                                error: "Unable to retrieve message history",
                            });
                        }
                    },
                );

                socket.on("disconnect", (reason) => {
                    console.log(`Socket disconnected: ${socket.id}`, reason);
                });
            });
        } catch (error) {
            console.error("Redis initialization failed:", error);

            await closeRedisClients();

            throw error;
        }
    }

    public async closeRedisClients() {
        await closeRedisClients();
    }

    get io() {
        return this._io;
    }
}

export default SocketService;
