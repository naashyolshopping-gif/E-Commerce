import { Server } from "socket.io";

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket) => {
    socket.on("join_admin", () => {
      socket.join("admin_room");
    });

    socket.on("disconnect", () => {});
  });

  return io;
};

export const getIO = () => {
  return io;
};

export const emitToAdmin = (event, data) => {
  if (io) {
    io.emit(event, data);
    io.to("admin_room").emit(event, data);
  }
};

