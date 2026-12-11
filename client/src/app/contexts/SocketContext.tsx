"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Socket } from "socket.io-client";
import {
  getSocket,
  updateSocketAuth,
  joinProductRoom,
  leaveProductRoom,
  joinOrderRoom,
  leaveOrderRoom,
  playNotificationChime,
} from "../../services/socketService";
import { SOCKET_EVENTS } from "../../constants/socketEvents";
import { useAuth } from "./AuthContext";
import { clearApiCache } from "../../services/api";

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  subscribe: (eventName: string, handler: (data: any, rawPayload?: any) => void) => () => void;
  playChime: () => void;
  joinProduct: (id: string) => void;
  leaveProduct: (id: string) => void;
  joinOrder: (id: string) => void;
  leaveOrder: (id: string) => void;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
  subscribe: () => () => {},
  playChime: () => {},
  joinProduct: () => {},
  leaveProduct: () => {},
  joinOrder: () => {},
  leaveOrder: () => {},
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const s = getSocket(token);
    setSocket(s);

    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);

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

  // Update socket credentials when user logs in or logs out
  useEffect(() => {
    updateSocketAuth(token);
  }, [token]);

  const subscribe = useCallback(
    (eventName: string, handler: (data: any, rawPayload?: any) => void) => {
      const s = getSocket();
      if (!s) return () => {};

      const wrappedHandler = (payload: any) => {
        try {
          // Clear short-TTL public GET cache so real-time refetches always load fresh data
          clearApiCache();
          const unwrapped =
            payload && typeof payload === "object" && "data" in payload && "eventType" in payload
              ? payload.data
              : payload;
          handler(unwrapped, payload);
        } catch (err) {
          console.error(`Socket error in event handler for ${eventName}:`, err);
        }
      };

      s.on(eventName, wrappedHandler);

      return () => {
        s.off(eventName, wrappedHandler);
      };
    },
    []
  );

  const playChime = useCallback(() => {
    playNotificationChime();
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        subscribe,
        playChime,
        joinProduct: joinProductRoom,
        leaveProduct: leaveProductRoom,
        joinOrder: joinOrderRoom,
        leaveOrder: leaveOrderRoom,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);

export const useRealtimeCustomerOrders = ({
  onCreated,
  onStatusChanged,
  onCancelled,
  onRefundUpdated,
}: {
  onCreated?: (order: any) => void;
  onStatusChanged?: (order: any) => void;
  onCancelled?: (order: any) => void;
  onRefundUpdated?: (refundData: any) => void;
} = {}) => {
  const { subscribe, playChime } = useSocket();

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    if (onCreated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.ORDER_CREATED, (order) => {
          playChime();
          onCreated(order);
        })
      );
    }

    if (onStatusChanged) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.ORDER_STATUS_CHANGED, (order) => {
          playChime();
          onStatusChanged(order);
        })
      );
    }

    if (onCancelled) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.ORDER_CANCELLED, (order) => {
          playChime();
          onCancelled(order);
        })
      );
    }

    if (onRefundUpdated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.ORDER_REFUND_UPDATED, (refundData) => {
          playChime();
          onRefundUpdated(refundData);
        })
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [subscribe, playChime, onCreated, onStatusChanged, onCancelled, onRefundUpdated]);
};

export const useRealtimeProductLive = (
  productId: string | null | undefined,
  {
    onProductUpdated,
    onInventoryUpdated,
    onReviewCreated,
  }: {
    onProductUpdated?: (product: any) => void;
    onInventoryUpdated?: (stockData: any) => void;
    onReviewCreated?: (reviewData: any) => void;
  } = {}
) => {
  const { subscribe, joinProduct, leaveProduct } = useSocket();

  useEffect(() => {
    if (!productId) return;
    joinProduct(productId);

    const unsubs: (() => void)[] = [];

    if (onProductUpdated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.PRODUCT_UPDATED, (data) => {
          if (String(data._id) === String(productId)) {
            onProductUpdated(data);
          }
        })
      );
    }

    if (onInventoryUpdated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.INVENTORY_UPDATED, (data) => {
          if (String(data.productId) === String(productId)) {
            onInventoryUpdated(data);
          }
        })
      );
    }

    if (onReviewCreated) {
      unsubs.push(
        subscribe(SOCKET_EVENTS.REVIEW_CREATED, (data) => {
          if (String(data.productId) === String(productId)) {
            onReviewCreated(data);
          }
        })
      );
    }

    return () => {
      unsubs.forEach((u) => u());
      leaveProduct(productId);
    };
  }, [productId, subscribe, joinProduct, leaveProduct, onProductUpdated, onInventoryUpdated, onReviewCreated]);
};

export const useRealtimeCustomerNotifications = (
  onNotification: (notif: any) => void
) => {
  const { subscribe, playChime } = useSocket();

  useEffect(() => {
    if (!onNotification) return;

    const unsub = subscribe(SOCKET_EVENTS.NOTIFICATION_NEW, (notif) => {
      playChime();
      onNotification(notif);
    });

    return unsub;
  }, [subscribe, playChime, onNotification]);
};

export default SocketContext;
