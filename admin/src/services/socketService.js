import { io } from "socket.io-client";
import { getToken } from "./api";
import { SOCKET_EVENTS } from "../constants/socketEvents";

let socketInstance = null;
let sharedAudioCtx = null;

const getAudioContext = () => {
  if (!sharedAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      sharedAudioCtx = new AudioContextClass();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

// Auto-unlock audio context on first user interaction
if (typeof window !== "undefined") {
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("click", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio, { passive: true });
}

export const playNotificationSound = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // High-clarity multi-tone notification chime (G5 -> C6 -> E6)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc2.type = "sine";
    osc3.type = "triangle";

    osc1.frequency.setValueAtTime(783.99, now); // G5
    osc1.frequency.exponentialRampToValueAtTime(1046.50, now + 0.12); // C6

    osc2.frequency.setValueAtTime(1046.50, now + 0.10);
    osc2.frequency.exponentialRampToValueAtTime(1318.51, now + 0.28); // E6

    osc3.frequency.setValueAtTime(1318.51, now + 0.22);
    osc3.frequency.exponentialRampToValueAtTime(1567.98, now + 0.45); // G6

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.70);

    osc1.connect(gain);
    osc2.connect(gain);
    osc3.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.22);

    osc2.start(now + 0.10);
    osc2.stop(now + 0.40);

    osc3.start(now + 0.22);
    osc3.stop(now + 0.70);
  } catch (e) {
    console.warn("Could not play notification sound:", e);
  }
};

const getBackendUrl = () => {
  return (
    import.meta.env.VITE_BACKEND_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
    "https://naashyol-backend.onrender.com"
  );
};

export const getSocket = () => {
  if (!socketInstance) {
    const serverUrl = getBackendUrl();
    const token = getToken();

    socketInstance = io(serverUrl, {
      auth: {
        token: token || undefined,
      },
      extraHeaders: token ? {
        Authorization: `Bearer ${token}`,
      } : {},
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    socketInstance.on("connect", () => {
      // Join admin rooms
      socketInstance.emit("join_admin");
    });
  }

  return socketInstance;
};

export const reconnectWithAuth = () => {
  if (socketInstance) {
    const token = getToken();
    socketInstance.auth = { token: token || undefined };
    if (!socketInstance.connected) {
      socketInstance.connect();
    } else {
      socketInstance.emit("join_admin");
    }
  }
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};

export default {
  getSocket,
  disconnectSocket,
  reconnectWithAuth,
  playNotificationSound,
  SOCKET_EVENTS,
};
