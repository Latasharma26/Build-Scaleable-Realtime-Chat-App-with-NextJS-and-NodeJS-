
import "dotenv/config";
import http = require("http");
import SocketServer from "./services/socket";

async function init() {
    const socketServer = new SocketServer();
    const httpServer = http.createServer();

    const Port = Number(process.env.PORT) || 8000;

    let isShuttingDown = false;
    let redisInitialized = false;

    try {
        // Initialize Redis and Socket.IO listeners
        await socketServer.initListeners();
        redisInitialized = true;

        socketServer.io.attach(httpServer);

        // Start HTTP server and handle startup errors
        await new Promise<void>((resolve, reject) => {
            const onError = (error: Error) => {
                reject(error);
            };

            httpServer.once("error", onError);

            httpServer.listen(Port, () => {
                httpServer.off("error", onError);

                httpServer.on("error", (error) => {
                    console.error("HTTP server error:", error);
                });

                console.log(`Server is running on port ${Port}`);
                resolve();
            });
        });

        // Graceful shutdown
        const shutdown = async (signal: string) => {
            if (isShuttingDown) return;

            isShuttingDown = true;

            console.log(`${signal} received. Shutting down server...`);

            try {
                await new Promise<void>((resolve) => {
                    socketServer.io.close(() => {
                        console.log("HTTP and Socket.IO servers closed.");
                        resolve();
                    });
                });

                await socketServer.closeRedisClients();

                console.log("Graceful shutdown completed.");
            } catch (error) {
                console.error("Shutdown failed:", error);
                process.exitCode = 1;
            }
        };

        process.on("SIGINT", () => void shutdown("SIGINT"));
        process.on("SIGTERM", () => void shutdown("SIGTERM"));

    } catch (error) {
        const serverError = error as NodeJS.ErrnoException;

        if (serverError.code === "EADDRINUSE") {
            console.error(`Port ${Port} is already in use.`);
        } else {
            console.error("Server startup failed:", error);
        }

        if (redisInitialized) {
            try {
                await socketServer.closeRedisClients();
            } catch (cleanupError) {
                console.error("Redis cleanup failed:", cleanupError);
            }
        }

        process.exitCode = 1;
    }
}

void init();
