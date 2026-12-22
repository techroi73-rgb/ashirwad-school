const http = require("http");
const fs = require("fs");
const path = require("path");

// Lightweight zero-dependency .env loader
function loadEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

const fileEnv = loadEnvFile(path.join(__dirname, ".env"));

// 1. Port strictly managed by .env / environment (no hardcoded port fallback)
const rawPort = process.env.PORT || fileEnv.PORT || fileEnv.VITE_PORT;
const PORT = Number(rawPort);
if (!rawPort || !Number.isInteger(PORT) || PORT <= 0 || PORT > 65535) {
  console.error(
    "ERROR: Valid PORT must be defined in .env (e.g., PORT=8135). Server aborted."
  );
  process.exit(1);
}

// 3. Allowed hosts strictly mapped from .env
const rawAllowedHosts =
  process.env.ALLOWED_HOSTS ||
  fileEnv.ALLOWED_HOSTS ||
  fileEnv.VITE_ALLOWED_HOSTS ||
  "*";
const allowAllHosts = rawAllowedHosts === "*" || rawAllowedHosts === "true";
const allowedHostList = allowAllHosts
  ? []
  : rawAllowedHosts
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);

function isHostAllowed(hostHeader) {
  if (allowAllHosts) return true;
  if (!hostHeader) return false;
  const hostname = hostHeader.split(":")[0].toLowerCase();
  return allowedHostList.some((pattern) => {
    if (pattern.startsWith(".")) {
      return hostname === pattern.slice(1) || hostname.endsWith(pattern);
    }
    return hostname === pattern;
  });
}

const DIST_DIR = path.resolve(__dirname, "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer((req, res) => {
  // Security Headers
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");

  if (!isHostAllowed(req.headers.host)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Blocked request. Host "${req.headers.host}" is not allowed.`);
    return;
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  let rawPath = (req.url || "/").split("?")[0].split("#")[0];
  try {
    rawPath = decodeURIComponent(rawPath);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  const relativePath = rawPath === "/" ? "index.html" : rawPath.replace(/^\/+/, "");
  const filePath = path.resolve(DIST_DIR, relativePath);

  // Strict directory traversal protection
  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": contentType });
      fs.createReadStream(filePath).pipe(res);
    } else {
      const indexPath = path.join(DIST_DIR, "index.html");
      fs.readFile(indexPath, (errIndex, content) => {
        if (errIndex) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end('404 Not Found - Please run "npm run build" first.');
        } else {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(content);
        }
      });
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Ashirwad School Production Server running on port ${PORT}`);
  console.log(
    `ALLOWED_HOSTS=${rawAllowedHosts} (from .env / environment)`
  );
});
