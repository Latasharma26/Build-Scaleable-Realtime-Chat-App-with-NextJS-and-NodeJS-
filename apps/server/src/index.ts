import "dotenv/config";
import http = require("http");
import SocketServer from "./services/socket";

async function init() {
    const socketServer = new SocketServer();

    const httpServer = http.createServer();

    const Port = process.env.PORT || 8000;

    await socketServer.initListeners();
    socketServer.io.attach(httpServer);

    httpServer.listen(Port, () => {
        console.log(`Server is running on port ${Port}`);
    });
}

init();