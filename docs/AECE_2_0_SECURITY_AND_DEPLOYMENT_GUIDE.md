# AECE 2.0 — Security and Deployment Guide

## 1. Security Architecture Summary

| Control | Implementation Details | Source Location |
|---|---|---|
| **Password Storage** | `scrypt` (`64`-byte derived key + `16`-byte random hex salt) verified via `crypto.timingSafeEqual` | `artifacts/api-server/src/services/auth.service.ts` |
| **Session Handling** | `32`-byte random `base64url` token stored hashed via SHA-256 in `sessions`; transmitted via `HttpOnly`, `SameSite=Lax` cookie (`secure: true` in production) | `routes/v1/auth.ts`, `middlewares/auth.ts` |
| **Atomic Setup** | Initial owner bootstrap (`POST /api/v1/auth/setup`) enforces an atomic empty-table guard inside transaction to prevent setup race conditions | `services/auth.service.ts` |
| **Workspace Isolation** | `createWorkspaceGuard` validates membership in `workspace_members` for `:workspaceId`, `X-Workspace-Id`, or session `activeWorkspaceId`; `WorkspaceOwnershipVerifier` checks cross-tenant `projectId`, `aiSystemId`, and `datasetId` references | `middlewares/auth.ts`, `repositories/workspace-ownership.ts` |
| **Role-Based Access Control** | Route-level role enforcement (`owner`, `administrator`, `analyst`, `reviewer`, `viewer`); non-owner admins cannot assign/remove `owner` or demote sole `owner` | `routes/v1/*.ts`, `routes/v1/workspaces.ts` |
| **Input Validation & SQL Safety** | Zod schema validation via `validateRequest`; Drizzle ORM parameterized queries; URL protocol check restricting `documentationUrl` to `http://` / `https://`; server-side verification of submitted fairness math | `middlewares/validate.ts`, `routes/v1/registry.ts`, `routes/v1/fairness.ts` |
| **HTTP Security Headers & CORS** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, strict `CSP`, production `HSTS`, CORS allowlist (`*` blocked in production, credentials enabled) | `middlewares/security.ts`, `config/env.ts` |
| **Rate Limiting** | Sliding-window rate limiter on `/auth/setup`, `/auth/register`, and `/auth/login` (`20/min` in production, `120/min` in dev) | `middlewares/rateLimit.ts`, `routes/v1/auth.ts` |
| **WebSocket Scoping** | `/ws` authenticates handshake token/cookie, closes unauthenticated connections (`1008`), and scopes broadcasts strictly to sockets holding membership in target workspace | `lib/websocket.ts` |
| **Audit Immutability** | `AuditRepository` omits update/delete APIs, chains events using SHA-256 `prev_hash` + `event_hash`, and exposes `GET /api/v1/audit/verify`; SQLite triggers enforce append-only behavior | `repositories/audit.repository.ts`, `lib/db/migrations/` |
| **Local-First AI & Data Privacy** | No mandatory cloud AI calls; Ollama (`127.0.0.1:11434`) is optional and offline-safe; raw Fairness CSV data remains client-side; `HealthService` exposes DB basename only | `providers/ai/registry.ts`, `services/health.service.ts`, `pages/FairnessLab.tsx` |

---

## 2. Production Deployment Requirements

1. **Reverse Proxy & TLS:** Place AECE behind a TLS-terminating reverse proxy (Nginx, Caddy, or enterprise load balancer) so HTTPS is enforced and `HttpOnly; Secure; SameSite=Lax` cookies + `Strict-Transport-Security` operate safely.
2. **Required Production Environment Variables:**
   ```powershell
   NODE_ENV=production
   PORT=3001
   CORS_ORIGIN=https://aece.yourdomain.internal
   SQLITE_DB_PATH=D:\aece-data\sqlite.db
   AI_PROVIDER=ollama        # or "disabled"
   CLOUD_AI_ENABLED=false    # keep local-first
   ```
   - `loadConfig()` rejects missing `PORT`, missing `CORS_ORIGIN`, wildcard `CORS_ORIGIN="*"`, or `AI_PROVIDER=openai` when `CLOUD_AI_ENABLED=false`.
3. **Static Frontend Serving:** Serve `artifacts/aece/dist/public/` via CDN/reverse proxy, forwarding `/api/*` and WebSocket upgrades `/ws` to `http://127.0.0.1:3001`.
4. **SQLite Operations & Backups:**
   - Mount `SQLITE_DB_PATH` on persistent local SSD storage (SQLite WAL mode is not suitable over unreliable network shares/NFS).
   - Schedule periodic backups using SQLite online backup API or maintenance-window file copies (including `-wal` and `-shm` files).
5. **Process Management:** Run `node artifacts/api-server/dist/index.cjs` under a service manager (Windows Service / NSSM, `systemd`, or container supervisor) with clean `SIGTERM`/`SIGINT` handling so `shutdown()` closes WebSockets and SQLite cleanly.
6. **Pre-Deployment Checklist:**
   - Verify `pnpm run typecheck`, `pnpm run test`, and `pnpm run build` all pass on the release commit.
   - Confirm `GET /api/v1/health/ready` reports `database.integrityOk: true`.
   - Confirm `GET /api/v1/audit/verify` returns `valid: true` for active workspaces.
   - For single-service Render hosting (Vite static bundle + Express + `/ws` on one origin with `/var/data/aece.sqlite`), see [AECE_2_0_RENDER_DEPLOYMENT.md](./AECE_2_0_RENDER_DEPLOYMENT.md).
