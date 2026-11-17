import { io, Socket } from "socket.io-client";
import { SOCKET_EVENTS } from "../constants/socketEvents";

let socketInstance: Socket | null = null;
let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      sharedAudioCtx = new AudioContextClass();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

// Auto-unlock audio on user interaction
if (typeof window !== "undefined") {
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("click", unlockAudio, { passive: true, once: false });
  window.addEventListener("keydown", unlockAudio, { passive: true, once: false });
}

export const playNotificationChime = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // Pleasant 2-tone melodic notification (E5 -> A5)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc2.type = "sine";

    osc1.frequency.setValueAtTime(659.25, now); // E5
    osc1.frequency.exponentialRampToValueAtTime(880.0, now + 0.12); // A5

    osc2.frequency.setValueAtTime(880.0, now + 0.10);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.35); // D6

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.18);

    osc2.start(now + 0.10);
    osc2.stop(now + 0.55);
  } catch (e) {
    console.warn("Could not play notification sound:", e);
  }
};

const getBackendUrl = (): string => {
  return (
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, "") ||
    "https://naashyol-backend.onrender.com"
  );
};

export const getSocket = (authToken?: string | null): Socket => {
  if (!socketInstance) {
    const serverUrl = getBackendUrl();
    const token = authToken || (typeof window !== "undefined" ? localStorage.getItem("token") : null);

    socketInstance = io(serverUrl, {
      auth: {
        token: token || undefined,
      },
      extraHeaders: token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {},
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
  }

  return socketInstance;
};

export const updateSocketAuth = (token: string | null) => {
  if (socketInstance) {
    socketInstance.auth = { token: token || undefined };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
  }
};

export const joinProductRoom = (productId: string) => {
  if (!productId) return;
  const socket = getSocket();
  socket.emit("join:product", productId);
};

export const leaveProductRoom = (productId: string) => {
  if (!productId) return;
  const socket = getSocket();
  socket.emit("leave:product", productId);
};

export const joinOrderRoom = (orderId: string) => {
  if (!orderId) return;
  const socket = getSocket();
  socket.emit("join:order", orderId);
};

export const leaveOrderRoom = (orderId: string) => {
  if (!orderId) return;
  const socket = getSocket();
  socket.emit("leave:order", orderId);
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};

export default {
  getSocket,
  updateSocketAuth,
  disconnectSocket,
  joinProductRoom,
  leaveProductRoom,
  joinOrderRoom,
  leaveOrderRoom,
  playNotificationChime,
  SOCKET_EVENTS,
};
