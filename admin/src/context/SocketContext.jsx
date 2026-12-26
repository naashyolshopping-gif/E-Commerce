import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { getSocket, disconnectSocket, playNotificationSound } from "../services/socketService";
import { SOCKET_EVENTS } from "../constants/socketEvents";
import { clearAdminApiCache } from "../services/api";

const SocketContext = createContext({
  socket: null,
  isConnected: false,
  subscribe: () => () => {},
  playChime: () => {},
});

export const SocketProvider = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState(null);
  const seenEventIdsRef = useRef(new Set());
  const activeListenersRef = useRef(new Map());

  useEffect(() => {
    const s = getSocket();
    setSocket(s);

    const onConnect = () => {
      setIsConnected(true);
    };

    const onDisconnect = () => {
      setIsConnected(false);
    };

    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);

    if (s.connected) {
      setIsConnected(true);
    }

    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
    };
  }, []);

  const subscribe = useCallback((eventName, handler) => {
    const s = getSocket();
    if (!s) return () => {};

    const wrappedHandler = (payload) => {
      try {
        // Deduplicate events by eventId + eventName to prevent duplicate processing
        if (payload && typeof payload === "object" && payload.eventId) {
          const dedupeKey = `${eventName}:${payload.eventId}`;
          if (seenEventIdsRef.current.has(dedupeKey)) return;
          seenEventIdsRef.current.add(dedupeKey);
          if (seenEventIdsRef.current.size > 500) {
            const first = seenEventIdsRef.current.values().next().value;
            seenEventIdsRef.current.delete(first);
          }
        }
        // Invalidate only the relevant short-TTL GET cache domain before handler refetches live data
        clearAdminApiCache(eventName);
        // Unwrap payload if it adheres to standard envelope { eventId, entityId, eventType, data }
        const unwrapped = payload && typeof payload === "object" && "data" in payload && "eventType" in payload
          ? payload.data
          : payload;
        handler(unwrapped, payload);
      } catch (err) {
        console.error(`Socket event handler error for ${eventName}:`, err);
      }
    };

    s.on(eventName, wrappedHandler);

    return () => {
      s.off(eventName, wrappedHandler);
    };
  }, []);

  const playChime = useCallback(() => {
    playNotificationSound();
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected, subscribe, playChime }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);

export const useRealtimeOrders = ({ onCreated, onStatusChanged, onCancelled, onReturnRequested } = {}) => {
  const { subscribe, playChime } = useSocket();

  useEffect(() => {
    const unsubs = [];

    if (onCreated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.ORDER_CREATED, (data) => {
          playChime();
          onCreated(data);
        })
      );
      unsubs.push(
        subscribe(SOCKET_EVENTS.LEGACY_NEW_ORDER, (data) => {
          onCreated(data);
        })
      );
    }

    if (onStatusChanged) {
      unsubs.push(subscribe(SOCKET_EVENTS.ORDER_STATUS_CHANGED, onStatusChanged));
      unsubs.push(subscribe(SOCKET_EVENTS.LEGACY_ORDER_UPDATED, onStatusChanged));
    }

    if (onCancelled) {
      unsubs.push(subscribe(SOCKET_EVENTS.ORDER_CANCELLED, onCancelled));
    }

    if (onReturnRequested) {
      unsubs.push(subscribe(SOCKET_EVENTS.ORDER_RETURN_REQUESTED, onReturnRequested));
      unsubs.push(subscribe(SOCKET_EVENTS.LEGACY_RETURN_DISPUTED, onReturnRequested));
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [subscribe, playChime, onCreated, onStatusChanged, onCancelled, onReturnRequested]);
};

export const useRealtimeProducts = ({ onCreated, onUpdated, onDeleted } = {}) => {
  const { subscribe } = useSocket();

  useEffect(() => {
    const unsubs = [];
    if (onCreated) unsubs.push(subscribe(SOCKET_EVENTS.PRODUCT_CREATED, onCreated));
    if (onUpdated) unsubs.push(subscribe(SOCKET_EVENTS.PRODUCT_UPDATED, onUpdated));
    if (onDeleted) unsubs.push(subscribe(SOCKET_EVENTS.PRODUCT_DELETED, onDeleted));

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [subscribe, onCreated, onUpdated, onDeleted]);
};

export const useRealtimeInventory = (onInventoryUpdated) => {
  const { subscribe, socket } = useSocket();

  useEffect(() => {
    if (!onInventoryUpdated) return;
    const unsubInv = subscribe(SOCKET_EVENTS.INVENTORY_UPDATED, onInventoryUpdated);
    const unsubWh = subscribe(SOCKET_EVENTS.WAREHOUSE_UPDATED, onInventoryUpdated);
    const onReconnect = () => onInventoryUpdated({ reconnected: true });
    socket?.on("connect", onReconnect);
    return () => {
      unsubInv();
      unsubWh();
      socket?.off("connect", onReconnect);
    };
  }, [subscribe, socket, onInventoryUpdated]);
};

export const useRealtimeVendor = (vendorId, onVendorChange) => {
  const { subscribe, socket } = useSocket();

  useEffect(() => {
    if (!onVendorChange) return;
    if (vendorId && socket) {
      socket.emit("join:vendor", String(vendorId));
    }
    const filterByVendor = (data) => {
      if (!vendorId || !data?.vendorId || String(data.vendorId) === String(vendorId)) {
        onVendorChange(data);
      }
    };
    const unsubs = [
      subscribe(SOCKET_EVENTS.VENDOR_PAYMENT_RECORDED, filterByVendor),
      subscribe(SOCKET_EVENTS.VENDOR_PAYMENT_REVERSED, filterByVendor),
      subscribe(SOCKET_EVENTS.VENDOR_PURCHASE_CREATED, filterByVendor),
      subscribe(SOCKET_EVENTS.VENDOR_PURCHASE_UPDATED, filterByVendor),
      subscribe(SOCKET_EVENTS.INVENTORY_UPDATED, () => onVendorChange({ type: "inventory" })),
    ];
    const onReconnect = () => {
      if (vendorId && socket) socket.emit("join:vendor", String(vendorId));
      onVendorChange({ reconnected: true });
    };
    socket?.on("connect", onReconnect);
    return () => {
      unsubs.forEach((u) => u());
      socket?.off("connect", onReconnect);
      if (vendorId && socket) {
        socket.emit("leave:vendor", String(vendorId));
      }
    };
  }, [vendorId, subscribe, socket, onVendorChange]);
};

export const useRealtimeCustomers = (onCustomerRegistered) => {
  const { subscribe, playChime } = useSocket();

  useEffect(() => {
    if (!onCustomerRegistered) return;
    const unsub = subscribe(SOCKET_EVENTS.CUSTOMER_REGISTERED, (customer) => {
      playChime();
      onCustomerRegistered(customer);
    });
    return unsub;
  }, [subscribe, playChime, onCustomerRegistered]);
};

export const useRealtimeReviews = ({ onCreated, onUpdated, onDeleted } = {}) => {
  const { subscribe, playChime } = useSocket();

  useEffect(() => {
    const unsubs = [];
    if (onCreated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.REVIEW_CREATED, (review) => {
          playChime();
          onCreated(review);
        })
      );
    }
    if (onUpdated) unsubs.push(subscribe(SOCKET_EVENTS.REVIEW_UPDATED, onUpdated));
    if (onDeleted) unsubs.push(subscribe(SOCKET_EVENTS.REVIEW_DELETED, onDeleted));

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [subscribe, playChime, onCreated, onUpdated, onDeleted]);
};

export default SocketContext;
