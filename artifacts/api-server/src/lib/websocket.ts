import { WebSocketServer, WebSocket } from "ws";
import type { Server, IncomingMessage } from "http";
import { logger } from "./logger.js";
import type { AuthService } from "../services/auth.service.js";
import { SESSION_COOKIE_NAME } from "../middlewares/auth.js";

let wss: WebSocketServer | null = null;
const startTime = Date.now();
const clientWorkspaceScopes = new WeakMap<WebSocket, Set<number>>();

export function getUptime(): number {
  return (Date.now() - startTime) / 1000;
}

function parseSessionCookieFromReq(req: IncomingMessage): string | undefined {
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(";");
    for (const part of parts) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === SESSION_COOKIE_NAME) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
  }
  const auth = req.headers.authorization;
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return undefined;
}

export function setupWebSocket(server: Server, authService?: AuthService): WebSocketServer {
  wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });

  wss.on("connection", async (ws, req) => {
    if (authService) {
      try {
        const token = parseSessionCookieFromReq(req);
        const resolved = await authService.resolveSession(token);
        if (!resolved) {
          ws.close(1008, "Authentication required");
          return;
        }
        clientWorkspaceScopes.set(
          ws,
          new Set(resolved.workspaces.map((w) => w.id)),
        );
      } catch {
        ws.close(1011, "Session verification error");
        return;
      }
    }

    logger.info({ ip: req.socket.remoteAddress }, "Authenticated WebSocket client connected");

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());
        logger.debug(
          { msgType: typeof msg?.type === "string" ? msg.type : "unknown" },
          "WebSocket message received",
        );
      } catch {
        logger.warn("Invalid WebSocket message received");
      }
    });

    ws.on("close", () => {
      logger.debug("WebSocket client disconnected");
    });

    ws.on("error", (err) => {
      logger.error({ err }, "WebSocket error");
    });

    ws.send(JSON.stringify({ type: "connected", message: "AECE WebSocket connected" }));
  });

  logger.info("WebSocket server initialized on /ws");
  return wss;
}

export function broadcast(type: string, data: unknown, targetWorkspaceId?: number | null): void {
  if (!wss) return;
  const message = JSON.stringify({ type, data, timestamp: new Date().toISOString() });
  wss.clients.forEach((client) => {
    if (client.readyState !== WebSocket.OPEN) return;
    const scopes = clientWorkspaceScopes.get(client);
    if (scopes) {
      if (targetWorkspaceId === null || targetWorkspaceId === undefined || !scopes.has(targetWorkspaceId)) {
        return;
      }
    }
    client.send(message);
  });
}

export async function closeWebSocket(): Promise<void> {
  if (!wss) return;
  const current = wss;
  wss = null;
  await new Promise<void>((resolve) => {
    current.clients.forEach((client) => {
      try {
        client.close();
      } catch {
        // ignore client close errors during shutdown
      }
    });
    current.close(() => resolve());
  });
}
