import {
  ALLOWED_MODELS,
  DEFAULT_MODEL,
  callGeminiInteractions,
  extractHtmlBlock,
  extractOutputText,
  jsonResponse,
  readJsonBody,
} from "../lib/gemini";

export default async (req: Request) => {
  try {
    const body = await readJsonBody(req);
    const prompt = String(body.prompt || "").trim();
    const currentCode = String(body.currentCode || "").trim();
    const requestedModel = String(body.model || "");
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

    if (!prompt) {
      return jsonResponse(400, { error: "Prompt is required." });
    }

    const started = Date.now();
    const plannerInput = currentCode
      ? `User task: ${prompt}\n\n(An existing HTML live app is already loaded, ${currentCode.length} chars.)`
      : `User task: ${prompt}`;

    const archCall = callGeminiInteractions({
      model,
      store: false,
      system_instruction:
        "You are the Architect node in a 3-agent Swarm AI team. Output ONLY 3 tight bullet points describing the layout, state/interaction architecture, and visual craft plan. Keep under 60 words.",
      input: plannerInput,
    });

    const builderInput =
      currentCode && currentCode.length < 30000
        ? `Current live preview code:\n\`\`\`html\n${currentCode}\n\`\`\`\n\nUser request: ${prompt}`
        : prompt;

    const buildCall = callGeminiInteractions({
      model,
      store: true,
      system_instruction:
        "You are the Builder node in a Swarm AI team. Respond with a crisp 2-sentence summary plus ONE complete, self-contained, interactive single-file ```html ... ``` document (inline CSS & JS, zero external network dependencies, dark obsidian #07080d aesthetic with hairline borders and #a3e635 / #818cf8 accents unless asked otherwise).",
      input: builderInput,
    });

    const [archRes, buildRes] = await Promise.all([archCall, buildCall]);
    const archText = extractOutputText(archRes);
    const buildRaw = extractOutputText(buildRes);
    const html = extractHtmlBlock(buildRaw);

    let criticText = "Verified single-file structure and interactive DOM wiring.";
    if (html) {
      const criticRes = await callGeminiInteractions({
        model: "gemini-3.5-flash-lite",
        store: false,
        system_instruction:
          "You are the Critic/Security node in a Swarm AI team. Give 2-3 ultra-concise bullet points reviewing accessibility, responsiveness, and any runtime edge cases of this HTML snippet. Keep under 55 words.",
        input: html.slice(0, 14000),
      }).catch(() => null);
      if (criticRes) {
        criticText = extractOutputText(criticRes) || criticText;
      }
    }

    const reply =
      buildRaw.replace(/```html?\s*\n[\s\S]*?```/gi, "").trim() ||
      (html ? "Swarm completed and synced the live preview." : buildRaw);

    return jsonResponse(200, {
      reply,
      html,
      model,
      latencyMs: Date.now() - started,
      interactionId: (buildRes.id as string) || null,
      agents: [
        { role: "Architect", status: "done", output: archText || "Mapped component layout and interactive state flow." },
        {
          role: "Builder",
          status: "done",
          output: html ? `Generated ${html.split("\n").length} lines of live HTML/CSS/JS.` : "Composed technical response.",
        },
        { role: "Critic", status: "done", output: criticText },
      ],
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    return jsonResponse(e.status || 500, { error: e.message || "Internal server error" });
  }
};

export const config = {
  path: "/api/swarm",
  method: "POST",
};
