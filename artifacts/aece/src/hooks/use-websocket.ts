import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetSystemStatusQueryKey, getGetHistoryQueryKey } from "@workspace/api-client-react";
import { getApiConfig } from "@/lib/api/config";
import { v1QueryKeys } from "@/lib/api/hooks";

export function useAppWebSocket() {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let reconnectTimer: number | undefined;
    let disposed = false;
    const { wsPath } = getApiConfig();

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}${wsPath}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { type?: string; data?: unknown };

          if (message.type === "system_update") {
            queryClient.setQueryData(getGetSystemStatusQueryKey(), message.data);
            void queryClient.invalidateQueries({ queryKey: v1QueryKeys.systemStatus() });
          } else if (
            message.type === "new_decision" ||
            message.type === "decision_override"
          ) {
            void queryClient.invalidateQueries({ queryKey: getGetHistoryQueryKey() });
            void queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() });
            void queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
          }
        } catch (error) {
          console.error("[WS] Failed to parse message:", error);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [queryClient]);

  return { isConnected };
}
