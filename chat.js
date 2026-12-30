// Vercel serverless function: POST /api/chat  {question, history}  ->  {answer, trace, ...}
"use strict";
const { answer } = require("../lib/agent.js");

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    if (process.env.ACCESS_CODE && body.code !== process.env.ACCESS_CODE) { res.status(401).json({ error: "wrong access code" }); return; }
    const q = String(body.question || "").trim();
    if (!q) { res.status(400).json({ error: "empty question" }); return; }
    if (q.length > 1200) { res.status(400).json({ error: "question too long (max 1200 characters)" }); return; }
    const out = await answer(q, body.history);
    res.status(200).json(out);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
};
