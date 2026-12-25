import { ALLOWED_MODELS, DEFAULT_MODEL, getApiKey, isGatewayManaged, jsonResponse } from "../lib/gemini";

export default async () => {
  return jsonResponse(200, {
    ok: true,
    geminiConfigured: Boolean(getApiKey()),
    aiGatewayDetected: isGatewayManaged(),
    defaultModel: DEFAULT_MODEL,
    models: Array.from(ALLOWED_MODELS),
    capabilities: ["chat", "swarm", "live-preview"],
  });
};

export const config = {
  path: "/api/health",
  method: "GET",
};
