import { Server } from "socket.io";
import { socketAuthMiddleware } from "../sockets/socketAuth.js";
import { registerSocketHandlers } from "../sockets/socketHandler.js";

let io = null;

export const initSocket = (httpServer) => {
  if (io) {
    return io;
  }

  io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingTimeout: 30000,
    pingInterval: 25000,
  });

  // Attach authentication middleware
  io.use(socketAuthMiddleware);

  // Register room connection handlers
  registerSocketHandlers(io);

  return io;
};

export const getIO = () => {
  return io;
};

export default {
  initSocket,
  getIO,
};
