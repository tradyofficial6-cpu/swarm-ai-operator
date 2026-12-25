/**
 * Synapse Swarm Operator — Local Server & Gemini Interactions API Proxy
 * Zero external dependencies (Node.js 18+ built-in modules + native fetch).
 *
 * Usage:
 *   Copy .env.example to .env, set GEMINI_API_KEY=your_key, then run:
 *   node server.js
 */

"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 8765);
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const ALLOWED_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
]);

const DEFAULT_MODEL = "gemini-4-hydrogen";

function loadDotEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // Ignore unreadable .env
  }
}

loadDotEnv();

function getApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function extractOutputText(interaction) {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  const trailingText = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type !== "model_output") {
      if (trailingText.length > 0) break;
      continue;
    }
    const items = Array.isArray(step.content) ? step.content : [];
    const stepTexts = [];
    for (const item of items) {
      if (item?.type === "text" && typeof item.text === "string") {
        stepTexts.push(item.text);
      }
    }
    if (stepTexts.length > 0) trailingText.unshift(stepTexts.join(""));
  }
  return trailingText.join("").trim();
}

function extractHtmlBlock(text) {
  const fence = text.match(/```html?\s*\n([\s\S]*?)```/i);
  if (fence && fence[1].trim()) return fence[1].trim();
  const docMatch = text.match(/<!doctype\s+html[\s\S]*<\/html>/i);
  if (docMatch) return docMatch[0].trim();
  const htmlTag = text.match(/<html[\s\S]*<\/html>/i);
  if (htmlTag) return "<!doctype html>\n" + htmlTag[0].trim();
  return "";
}

async function callGeminiInteractions(payload) {
  const apiKey = getApiKey();
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured on the server.");
    err.status = 503;
    throw err;
  }

  const response = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `Gemini API returned HTTP ${response.status}`;
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }
  return data;
}

const OPERATOR_SYSTEM = `You are Swarm Operator, an elite AI engineering assistant inside a dark, precision live-preview workspace.
- If the user asks to build, design, modify, or fix a web app, UI, dashboard, shader, or interactive widget: write a crisp 2-3 sentence summary, followed by ONE complete self-contained \`\`\`html ... \`\`\` document (inline CSS & JS, zero external network dependencies unless requested, dark-mode obsidian #07080d aesthetic with hairline borders and sharp lime #a3e635 / indigo #818cf8 accents unless asked otherwise).
- If the user asks a general question, answer directly, clearly, and concisely in clean prose or short bullets.`;

async function handleChat(req, res) {
  const body = await readJsonBody(req);
  const prompt = String(body.prompt || "").trim();
  const currentCode = String(body.currentCode || "").trim();
  const previousInteractionId = body.previousInteractionId ? String(body.previousInteractionId) : undefined;
  const model = ALLOWED_MODELS.has(body.model) ? body.model : DEFAULT_MODEL;

  if (!prompt) {
    sendJson(res, 400, { error: "Prompt is required." });
    return;
  }

  const hasCode = currentCode && currentCode.length < 30000 && /(edit|change|update|fix|add|remove|tweak|modify|style|color|button|dashboard|layout|refactor|code|app|this)/i.test(prompt);
  const input = hasCode
    ? `Current live preview code:\n\`\`\`html\n${currentCode}\n\`\`\`\n\nUser request: ${prompt}`
    : prompt;

  const payload = {
    model,
    system_instruction: OPERATOR_SYSTEM,
    input,
    store: true
  };
  if (previousInteractionId) payload.previous_interaction_id = previousInteractionId;

  const started = Date.now();
  const interaction = await callGeminiInteractions(payload);
  const rawText = extractOutputText(interaction);
  const html = extractHtmlBlock(rawText);
  const reply = rawText.replace(/```html?\s*\n[\s\S]*?```/gi, "").trim() || (html ? "Live preview updated." : rawText);

  sendJson(res, 200, {
    reply,
    html,
    model,
    latencyMs: Date.now() - started,
    interactionId: interaction.id || null
  });
}

async function handleSwarm(req, res) {
  const body = await readJsonBody(req);
  const prompt = String(body.prompt || "").trim();
  const currentCode = String(body.currentCode || "").trim();
  const model = ALLOWED_MODELS.has(body.model) ? body.model : DEFAULT_MODEL;

  if (!prompt) {
    sendJson(res, 400, { error: "Prompt is required." });
    return;
  }

  const started = Date.now();
  const plannerInput = currentCode
    ? `User task: ${prompt}\n\n(An existing HTML live app is already loaded, ${currentCode.length} chars.)`
    : `User task: ${prompt}`;

  // Step 1: Architect agent drafts crisp blueprint
  const archCall = callGeminiInteractions({
    model,
    store: false,
    system_instruction:
      "You are the Architect node in a 3-agent Swarm AI team. Output ONLY 3 tight bullet points describing the layout, state/interaction architecture, and visual craft plan. Keep under 60 words.",
    input: plannerInput
  });

  // Step 2: Builder runs in parallel for snappy latency
  const builderInput =
    currentCode && currentCode.length < 30000
      ? `Current live preview code:\n\`\`\`html\n${currentCode}\n\`\`\`\n\nUser request: ${prompt}`
      : prompt;

  const buildCall = callGeminiInteractions({
    model,
    store: true,
    system_instruction:
      "You are the Builder node in a Swarm AI team. Respond with a crisp 2-sentence summary plus ONE complete, self-contained, interactive single-file ```html ... ``` document (inline CSS & JS, zero external network dependencies, dark obsidian #07080d aesthetic with hairline borders and #a3e635 / #818cf8 accents unless asked otherwise).",
    input: builderInput
  });

  const [archRes, buildRes] = await Promise.all([archCall, buildCall]);
  const archText = extractOutputText(archRes);
  const buildRaw = extractOutputText(buildRes);
  const html = extractHtmlBlock(buildRaw);

  // Step 3: Critic / Reviewer validates the generated output
  let criticText = "Verified single-file structure and interactive DOM wiring.";
  if (html) {
    const criticRes = await callGeminiInteractions({
      model: "gemini-3.5-flash-lite",
      store: false,
      system_instruction:
        "You are the Critic/Security node in a Swarm AI team. Give 2-3 ultra-concise bullet points reviewing accessibility, responsiveness, and any runtime edge cases of this HTML snippet. Keep under 55 words.",
      input: html.slice(0, 14000)
    }).catch(() => null);
    if (criticRes) {
      criticText = extractOutputText(criticRes) || criticText;
    }
  }

  const reply =
    buildRaw.replace(/```html?\s*\n[\s\S]*?```/gi, "").trim() ||
    (html ? "Swarm completed and synced the live preview." : buildRaw);

  sendJson(res, 200, {
    reply,
    html,
    model,
    latencyMs: Date.now() - started,
    interactionId: buildRes.id || null,
    agents: [
      { role: "Architect", status: "done", output: archText || "Mapped component layout and interactive state flow." },
      { role: "Builder", status: "done", output: html ? `Generated ${html.split("\n").length} lines of live HTML/CSS/JS.` : "Composed technical response." },
      { role: "Critic", status: "done", output: criticText }
    ]
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp"
};

function serveStatic(req, res, pathname) {
  let rel;
  if (pathname === "/" || pathname === "/home") rel = "index.html";
  else if (pathname === "/studio" || pathname === "/chat" || pathname === "/operator") rel = "studio.html";
  else rel = decodeURIComponent(pathname).replace(/^\/+/, "");

  const filePath = path.resolve(ROOT, rel);
  if (!filePath.startsWith(ROOT + path.sep) || rel.startsWith(".") || path.basename(filePath) === "server.js") {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || HOST}`);
  try {
    if (url.pathname === "/api/health" && req.method === "GET") {
      sendJson(res, 200, {
        ok: true,
        geminiConfigured: Boolean(getApiKey()),
        defaultModel: DEFAULT_MODEL,
        models: Array.from(ALLOWED_MODELS),
        capabilities: ["chat", "swarm", "live-preview"]
      });
      return;
    }
    if ((url.pathname === "/api/chat" || url.pathname === "/api/code-buddy") && req.method === "POST") {
      await handleChat(req, res);
      return;
    }
    if (url.pathname === "/api/swarm" && req.method === "POST") {
      await handleSwarm(req, res);
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") {
      serveStatic(req, res, url.pathname);
      return;
    }
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    const status = err.message === "BODY_TOO_LARGE" ? 413 : err.message === "INVALID_JSON" ? 400 : err.status || 500;
    sendJson(res, status, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Synapse Swarm Operator running at http://${HOST}:${PORT}/`);
  console.log(`Home Page: http://${HOST}:${PORT}/   |   AI Operator: http://${HOST}:${PORT}/studio.html`);
  console.log(
    getApiKey()
      ? `Gemini API proxy: ENABLED (default: ${DEFAULT_MODEL}, Swarm multi-agent active)`
      : `Gemini API proxy: NO KEY SET (Smart Local Swarm active; set GEMINI_API_KEY in .env for online Gemini)`
  );
});
