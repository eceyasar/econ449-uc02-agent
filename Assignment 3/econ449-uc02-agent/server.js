// Local test server (same code as on Vercel): node server.js  ->  http://localhost:3000
// Reads the key from a local .env file (LLM_API_KEY=...), which is listed in .gitignore.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const handler = require("./api/chat.js");
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript" };

http.createServer((req, res) => {
  if (req.url.startsWith("/api/chat")) {
    let b = ""; req.on("data", c => (b += c)); req.on("end", () => {
      req.body = b; res.status = c => { res.statusCode = c; return res; };
      res.json = o => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
      handler(req, res);
    });
    return;
  }
  const f = path.join(__dirname, req.url === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(__dirname) || !fs.existsSync(f) || f.includes(`${path.sep}.env`)) { res.statusCode = 404; res.end("not found"); return; }
  res.setHeader("content-type", TYPES[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log("http://localhost:" + (process.env.PORT || 3000)));
