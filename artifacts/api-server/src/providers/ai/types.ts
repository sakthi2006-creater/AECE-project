export type AIProviderKind = "ollama" | "disabled" | "openai";

export type AIProviderAvailabilityState =
  | "available"
  | "server_unreachable"
  | "model_missing"
  | "timeout"
  | "disabled";

export interface AIProviderStatus {
  provider: AIProviderKind;
  locality: "local" | "cloud" | "none";
  available: boolean;
  state: AIProviderAvailabilityState;
  mode: "local-llm" | "cloud-llm" | "rule-based-fallback";
  endpoint?: string;
  configuredModel?: string;
  installedModels: string[];
  reason: string;
  checkedAt: string;
}

export interface AIGenerateRequest {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
}

export interface AIGenerateResponse {
  provider: AIProviderKind;
  model: string;
  content: string;
  durationMs: number;
}

export interface AIProvider {
  readonly kind: AIProviderKind;
  readonly locality: "local" | "cloud" | "none";
  checkAvailability(): Promise<AIProviderStatus>;
  generate(request: AIGenerateRequest): Promise<AIGenerateResponse>;
}
