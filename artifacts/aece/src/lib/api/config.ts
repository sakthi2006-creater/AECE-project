export interface FrontendApiConfig {
  apiBaseUrl: string;
  legacyApiBaseUrl: string;
  wsPath: string;
  requestTimeoutMs: number;
}

function normalizeBasePath(value: string | undefined, fallback: string): string {
  const raw = value?.trim();
  if (!raw) return fallback;
  return raw.replace(/\/+$/, "") || fallback;
}

export function getApiConfig(): FrontendApiConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    apiBaseUrl: normalizeBasePath(env["VITE_API_BASE_URL"], "/api/v1"),
    legacyApiBaseUrl: "/api",
    wsPath: normalizeBasePath(env["VITE_WS_PATH"], "/ws"),
    requestTimeoutMs: 15000,
  };
}
