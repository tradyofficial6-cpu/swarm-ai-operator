import {
  ALLOWED_MODELS,
  DEFAULT_MODEL,
  callGeminiInteractions,
  extractHtmlBlock,
  extractOutputText,
  jsonResponse,
  readJsonBody,
} from "../lib/gemini";

const OPERATOR_SYSTEM = `You are Swarm Operator, an elite AI engineering assistant inside a dark, precision live-preview workspace.
- If the user asks to build, design, modify, or fix a web app, UI, dashboard, shader, or interactive widget: write a crisp 2-3 sentence summary, followed by ONE complete self-contained \`\`\`html ... \`\`\` document (inline CSS & JS, zero external network dependencies unless requested, dark-mode obsidian #07080d aesthetic with hairline borders and sharp lime #a3e635 / indigo #818cf8 accents unless asked otherwise).
- If the user asks a general question, answer directly, clearly, and concisely in clean prose or short bullets.`;

export default async (req: Request) => {
  try {
    const body = await readJsonBody(req);
    const prompt = String(body.prompt || "").trim();
    const currentCode = String(body.currentCode || "").trim();
    const previousInteractionId = body.previousInteractionId ? String(body.previousInteractionId) : undefined;
    const requestedModel = String(body.model || "");
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

    if (!prompt) {
      return jsonResponse(400, { error: "Prompt is required." });
    }

    const hasCode =
      currentCode &&
      currentCode.length < 30000 &&
      /(edit|change|update|fix|add|remove|tweak|modify|style|color|button|dashboard|layout|refactor|code|app|this)/i.test(
        prompt
      );

    const input = hasCode
      ? `Current live preview code:\n\`\`\`html\n${currentCode}\n\`\`\`\n\nUser request: ${prompt}`
      : prompt;

    const payload: Record<string, unknown> = {
      model,
      system_instruction: OPERATOR_SYSTEM,
      input,
      store: true,
    };
    if (previousInteractionId) payload.previous_interaction_id = previousInteractionId;

    const started = Date.now();
    const interaction = await callGeminiInteractions(payload);
    const rawText = extractOutputText(interaction);
    const html = extractHtmlBlock(rawText);
    const reply =
      rawText.replace(/```html?\s*\n[\s\S]*?```/gi, "").trim() || (html ? "Live preview updated." : rawText);

    return jsonResponse(200, {
      reply,
      html,
      model,
      latencyMs: Date.now() - started,
      interactionId: (interaction.id as string) || null,
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    return jsonResponse(e.status || 500, { error: e.message || "Internal server error" });
  }
};

export const config = {
  path: ["/api/chat", "/api/code-buddy"],
  method: "POST",
};
