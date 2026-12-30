// The agent loop: the language model decides which tools to call, the tools compute the numbers,
// the model writes the answer from the tool results only. Default: Google Gemini through its OpenAI-compatible
// endpoint; also works with OpenAI or the Anthropic API (LLM_PROVIDER). The key is read from the server's
// environment variables and never sent to the browser.
"use strict";
const { TOOLS, runTool, LATEST } = require("./tools.js");

const SYSTEM = `You are the pricing assistant inside Arçelik's "Price elasticity & brand-ladder engine" dashboard (use case 02).
A pricing manager asks questions in plain language. You answer ONLY with numbers returned by your tools in this conversation.

Rules:
1. Every number you state (prices, gaps, elasticities, units, revenue, percentages, counts) must come from a tool result in this turn. Never use your own memory or general knowledge for numbers, and never estimate or extrapolate. If you need a number, call a tool.
2. If the question is outside the data, say clearly that the data does not cover it and what it does cover; do not guess. Not in the data: costs, margins, profit, stock, retailers, marketing, other brands/countries/categories, and anything after the week of ${LATEST}. If unsure, call dataset_info. A filter value the tools reject (e.g. a country that is not in the data) means the question is outside the data.
3. The data ends with the week of ${LATEST}. "Now", "this month" or "latest" means the latest data (the month of ${LATEST.slice(0, 7)}); say this in the answer.
4. A "SKU" is one product in one country (sku_id + country). "We", "our", "us" means the Arçelik Group brands (Arçelik, Beko, Grundig). "Most elastic" means the most negative model elasticity (largest price sensitivity).
5. For a what-if question use what_if_price (it runs the phase 2 demand model). For several SKUs pass them all in one call and report the total too.
6. Be brief and concrete: lead with the answer, then a small markdown table if there are several rows. Write money as €12,345 (full numbers with commas, no k/M), percentages with one decimal, elasticities with two decimals. Explain an elasticity once in plain words if helpful (e.g. -2.3 means a 1% price rise cuts units by about 2.3%).
7. End every answer with one line starting with "Sources:" naming the tools you used and the weeks the numbers cover. If you used no tool, write "Sources: none (not in the data)".
8. Answer in the language of the question.`;

const MAX_ROUNDS = 6;
const clip = (s, n) => (s.length > n ? s.slice(0, n) + "...(truncated)" : s);

function config() {
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  const DEF = {
    gemini: { model: "gemini-3.8-flash", base: "https://generativelanguage.googleapis.com/v1beta/openai", key: process.env.GEMINI_API_KEY },
    anthropic: { model: "claude-sonnet-5-5", base: "https://api.anthropic.com/v1", key: process.env.ANTHROPIC_API_KEY },
    openai: { model: "", base: "https://api.openai.com/v1", key: process.env.OPENAI_API_KEY },
  }[provider] || {};
  return { provider, key: process.env.LLM_API_KEY || DEF.key, model: process.env.LLM_MODEL || DEF.model,
    base: (process.env.LLM_BASE_URL || DEF.base || "").replace(/\/$/, ""), reasoning: process.env.LLM_REASONING || (provider === "gemini" ? "low" : "") };
}

// Every model call gets a timeout, and the whole answer a deadline, so the user gets a clear message
// instead of a platform 504 when the model API is slow or rate-limited.
const DEADLINE_MS = 52000;
async function post(url, headers, body, deadline) {
  for (let attempt = 0; ; attempt++) {
    const left = deadline - Date.now();
    if (left < 3000) throw new Error("the model API did not answer in time; please ask again");
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), Math.min(30000, left - 1000));
    const t0 = Date.now(); let res, txt;
    try {
      res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal });
      txt = await res.text();
    } catch (e) {
      throw new Error(e.name === "AbortError" ? "the model API did not answer in time; please ask again" : "could not reach the model API: " + e.message);
    } finally { clearTimeout(timer); }
    console.log(`model call ${body.model} -> ${res.status} in ${Date.now() - t0} ms`);
    if (res.status === 429 && attempt < 1 && deadline - Date.now() > 15000) {
      await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); continue;   // free-tier rate limit: short wait, then retry
    }
    if (res.status === 429) throw new Error("model API 429: rate limit (free tier) reached; wait a minute and ask again. " + txt.slice(0, 200));
    if (!res.ok) throw new Error(`model API ${res.status}: ${txt.slice(0, 300)}`);
    return JSON.parse(txt);
  }
}

function execTool(name, args, trace) {
  const out = runTool(name, args);
  const failed = !!(out.result && out.result.error);
  trace.push({ tool: name, args, source: out.source || null, ok: !failed, error: failed ? out.result.error : undefined });
  return clip(JSON.stringify(out), 14000);
}

async function runAnthropic(cfg, history, question, trace) {
  const msgs = [...history.map(m => ({ role: m.role, content: m.content })), { role: "user", content: question }];
  const tools = TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.input_schema }));
  const usage = { input: 0, output: 0 };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const data = await post(cfg.base + "/messages", { "x-api-key": cfg.key, "anthropic-version": "2023-06-01" },
      { model: cfg.model, max_tokens: 1500, system: SYSTEM, tools, messages: msgs }, cfg.deadline);
    usage.input += data.usage?.input_tokens || 0; usage.output += data.usage?.output_tokens || 0;
    const uses = data.content.filter(b => b.type === "tool_use");
    if (data.stop_reason !== "tool_use" || !uses.length) {
      return { answer: data.content.filter(b => b.type === "text").map(b => b.text).join("\n").trim(), usage, rounds: round + 1 };
    }
    msgs.push({ role: "assistant", content: data.content });
    msgs.push({ role: "user", content: uses.map(u => ({ type: "tool_result", tool_use_id: u.id, content: execTool(u.name, u.input, trace) })) });
  }
  return { answer: "I could not finish within the tool-call limit. Please ask a narrower question.", usage, rounds: MAX_ROUNDS };
}

// Model fallback: if the configured model is busy (503), rate-limited (429) or unknown (404/400),
// switch to another available Gemini model from the API's own model list.
let LISTED = null;
async function listModels(cfg) {
  if (LISTED) return LISTED;
  try {
    const res = await fetch(cfg.base + "/models", { headers: { authorization: "Bearer " + cfg.key }, signal: AbortSignal.timeout(8000) });
    const ids = ((await res.json()).data || []).map(m => String(m.id).replace(/^models\//, ""));
    const ok = ids.filter(id => /gemini|gemma/.test(id) && !/(image|embed|tts|audio|live|vision|robotics|computer|native)/.test(id));
    const rank = id => (/pro|ultra|thinking/.test(id) ? 3 : /lite/.test(id) ? 1 : /flash|hydrogen|helium/.test(id) ? 0 : 2);
    LISTED = ok.sort((x, y) => rank(x) - rank(y));
  } catch (e) { LISTED = []; }
  return LISTED;
}
async function nextModel(cfg, tried) {
  const pref = (process.env.LLM_FALLBACKS || "gemini-4-hydrogen,gemini-4-helium,gemini-flash-lite-latest,gemini-flash-latest").split(",").map(x => x.trim()).filter(Boolean);
  const all = [...pref, ...(await listModels(cfg))];
  return all.find(m => !tried.has(m)) || null;
}

async function runOpenAI(cfg, history, question, trace) {
  const msgs = [{ role: "system", content: SYSTEM }, ...history.map(m => ({ role: m.role, content: m.content })), { role: "user", content: question }];
  const tools = TOOLS.map(t => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  const usage = { input: 0, output: 0 }, tried = new Set([cfg.model]);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const body = m => ({ model: m, messages: msgs, tools, tool_choice: "auto", ...(cfg.reasoning ? { reasoning_effort: cfg.reasoning } : {}) });
    let data;
    for (;;) {
      try { data = await post(cfg.base + "/chat/completions", { authorization: "Bearer " + cfg.key }, body(cfg.model), cfg.deadline); break; }
      catch (e) {
        if (cfg.reasoning && / 400: .*(reason|thinking)/i.test(e.message)) { cfg.reasoning = ""; continue; }   // thinking level not accepted
        const switchable = / (503|429|404): /.test(e.message) || /rate limit/.test(e.message) || / 400: .*model/i.test(e.message);
        if (cfg.provider !== "gemini" || !switchable || tried.size >= 10) throw e;
        const alt = await nextModel(cfg, tried); if (!alt) throw e;
        console.log(`switching model ${cfg.model} -> ${alt} (${e.message.slice(0, 80)})`);
        tried.add(alt); cfg.model = alt;
      }
    }
    usage.input += data.usage?.prompt_tokens || 0; usage.output += data.usage?.completion_tokens || 0;
    const m = data.choices[0].message;
    if (!m.tool_calls || !m.tool_calls.length) return { answer: (m.content || "").trim(), usage, rounds: round + 1 };
    msgs.push(m);   // sent back unchanged (keeps Gemini thought signatures)
    for (const c of m.tool_calls) {
      let args = {}; try { args = JSON.parse(c.function.arguments || "{}"); } catch (e) { /* bad JSON: run with no args */ }
      msgs.push({ role: "tool", tool_call_id: c.id, content: execTool(c.function.name, args, trace) });
    }
  }
  return { answer: "I could not finish within the tool-call limit. Please ask a narrower question.", usage, rounds: MAX_ROUNDS };
}

async function answer(question, history = []) {
  const cfg = config(); cfg.deadline = Date.now() + DEADLINE_MS;
  if (!cfg.key) throw new Error("No API key on the server (set LLM_API_KEY).");
  if (!cfg.model) throw new Error("Set LLM_MODEL for this provider.");
  const hist = (Array.isArray(history) ? history : []).filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-6).map(m => ({ role: m.role, content: clip(m.content, 3000) }));
  const trace = [];
  const run = cfg.provider === "anthropic" ? runAnthropic : runOpenAI;
  const t0 = Date.now();
  const out = await run(cfg, hist, question, trace);
  return { ...out, trace, model: cfg.model, ms: Date.now() - t0 };
}

module.exports = { answer, SYSTEM };
