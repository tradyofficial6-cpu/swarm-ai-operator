export const ALLOWED_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
]);

export const DEFAULT_MODEL = "gemini-4-hydrogen";
export const MAX_BODY_BYTES = 1024 * 1024;

export function isGatewayManaged(): boolean {
  return Boolean(Netlify.env.get("GOOGLE_GEMINI_BASE_URL"));
}

export function getApiKey(): string {
  // Only use an explicit user-provided key for direct Google Interactions API calls.
  // Netlify AI Gateway auto-injects GEMINI_API_KEY + GOOGLE_GEMINI_BASE_URL, which
  // is not valid against generativelanguage.googleapis.com and should not expose
  // site-owner credits on a public app without opt-in and rate limiting.
  const googleKey = Netlify.env.get("GOOGLE_API_KEY") || "";
  if (googleKey) return googleKey;
  if (isGatewayManaged()) return "";
  return Netlify.env.get("GEMINI_API_KEY") || "";
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    const err = new Error("BODY_TOO_LARGE") as Error & { status?: number };
    err.status = 413;
    throw err;
  }
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    const err = new Error("INVALID_JSON") as Error & { status?: number };
    err.status = 400;
    throw err;
  }
}

export function extractOutputText(interaction: Record<string, unknown>): string {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  const trailingText: string[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as { type?: string; content?: Array<{ type?: string; text?: string }> };
    if (step?.type !== "model_output") {
      if (trailingText.length > 0) break;
      continue;
    }
    const items = Array.isArray(step.content) ? step.content : [];
    const stepTexts: string[] = [];
    for (const item of items) {
      if (item?.type === "text" && typeof item.text === "string") {
        stepTexts.push(item.text);
      }
    }
    if (stepTexts.length > 0) trailingText.unshift(stepTexts.join(""));
  }
  return trailingText.join("").trim();
}

export function extractHtmlBlock(text: string): string {
  const fence = text.match(/```html?\s*\n([\s\S]*?)```/i);
  if (fence && fence[1].trim()) return fence[1].trim();
  const docMatch = text.match(/<!doctype\s+html[\s\S]*<\/html>/i);
  if (docMatch) return docMatch[0].trim();
  const htmlTag = text.match(/<html[\s\S]*<\/html>/i);
  if (htmlTag) return "<!doctype html>\n" + htmlTag[0].trim();
  return "";
}

export async function callGeminiInteractions(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const apiKey = getApiKey();
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured on the site.") as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const response = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const apiErr = data?.error as { message?: string } | undefined;
    const err = new Error(apiErr?.message || `Gemini API returned HTTP ${response.status}`) as Error & {
      status?: number;
    };
    err.status = response.status;
    throw err;
  }
  return data;
}
