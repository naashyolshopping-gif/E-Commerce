import { initSocket as initSocketServer, getIO as getSocketIO } from "../config/socket.js";
import { emitToAdmins, emitBroadcast } from "../services/realtimeService.js";

export const initSocket = (httpServer) => {
  return initSocketServer(httpServer);
};

export const getIO = () => {
  return getSocketIO();
};

export const emitToAdmin = (event, data) => {
  emitToAdmins(event, data?._id || data?.orderId || null, data, event);
};

export const emitGlobal = (event, data) => {
  emitBroadcast(event, data?._id || null, data);
};

export default {
  initSocket,
  getIO,
  emitToAdmin,
  emitGlobal,
};
