import "dotenv/config";
import http from "node:http";
import connectDB from "./config/db.js";
import { createApp } from "./app.js";
import { initSocket } from "./sockets/socket.js";
import { startAttemptSweeper } from "./services/attemptSweeper.js";

await connectDB();

const { app, allowedOrigins } = createApp();
console.log("Allowed Origins:", allowedOrigins);

const DEFAULT_PORT = process.env.PORT ? Number(process.env.PORT) : 5000;
const server = http.createServer(app);

initSocket(server);
startAttemptSweeper(30000);

const tryListen = (port) => {
  server.listen(port, () => {
    console.log(`Server running on port ${port}`);
    console.log("Allowed Origins:", allowedOrigins);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`Port ${port} in use, trying ${port + 1}...`);
      server.removeAllListeners("error");
      tryListen(port + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
};

tryListen(DEFAULT_PORT);
