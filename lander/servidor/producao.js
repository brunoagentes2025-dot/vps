// servidor de produção: entrega o jogo pronto (pasta dist) e o multijogador em /jogo, sem depender do Vite.
// Uso: BASE=/lander/ npm run build  e depois  node servidor/producao.js
import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createGzip } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aceitarWebSocket } from "./ws.js";
import { criarSalas } from "./salas.js";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(process.env.DIST ?? path.join(AQUI, "..", "dist"));
const PORTA = Number(process.env.PORT ?? 3000);
// o endereço-base pode chegar com o prefixo (/lander/...) ou sem ele (quando o proxy já o retira): os dois funcionam
const BASE = "/" + (process.env.BASE ?? "/").split("/").filter(Boolean).join("/");
const PREFIXO = BASE === "/" ? "" : BASE;

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".wasm": "application/wasm",
  ".hdr": "application/octet-stream", ".env": "application/octet-stream", ".txt": "text/plain; charset=utf-8",
};
const COMPRIMIVEL = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".gltf", ".txt"]);

function caminhoDoArquivo(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (p.includes("\0")) return null;
  if (PREFIXO && (p === PREFIXO || p.startsWith(PREFIXO + "/"))) p = p.slice(PREFIXO.length) || "/";
  if (p.endsWith("/")) p += "index.html";
  const arquivo = path.resolve(DIST, "." + path.posix.normalize("/" + p));
  return arquivo === DIST || arquivo.startsWith(DIST + path.sep) ? arquivo : null;
}

async function servir(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  const arquivo = caminhoDoArquivo(new URL(req.url, "http://x").pathname);
  let info = null;
  try { info = arquivo && (await stat(arquivo)); } catch {}
  if (!info?.isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    return res.end(req.method === "HEAD" ? undefined : "não encontrado");
  }

  const ext = path.extname(arquivo).toLowerCase();
  const nome = path.basename(arquivo);
  const etag = `W/"${info.size}-${Math.floor(info.mtimeMs)}"`;
  const cabecas = {
    "Content-Type": TIPOS[ext] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    ETag: etag,
    // configurações e lista de fases mudam quando você publica: sempre confere; arquivos com hash no nome nunca mudam
    "Cache-Control": nome === "config.json" || nome === "lista.json" || ext === ".html"
      ? "no-cache" : /-[\w-]{8,}\.\w+$/.test(nome) ? "public, max-age=31536000, immutable" : "public, max-age=300",
    Vary: "Accept-Encoding",
  };
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, cabecas);
    return res.end();
  }
  const comprimir = COMPRIMIVEL.has(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  if (comprimir) cabecas["Content-Encoding"] = "gzip";
  else cabecas["Content-Length"] = info.size;
  res.writeHead(200, cabecas);
  if (req.method === "HEAD") return res.end();
  const leitura = createReadStream(arquivo);
  leitura.on("error", () => res.destroy());
  (comprimir ? leitura.pipe(createGzip()) : leitura).pipe(res);
}

export function iniciar({ porta = PORTA } = {}) {
  const servidor = http.createServer((req, res) => {
    servir(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  const { aceitar } = criarSalas();
  // com o prefixo e sem ele
  aceitarWebSocket(servidor, `${PREFIXO}/jogo`, aceitar);
  if (PREFIXO) aceitarWebSocket(servidor, "/jogo", aceitar);
  servidor.listen(porta, "0.0.0.0", () =>
    console.log(`Lander em http://0.0.0.0:${servidor.address().port}${BASE} (arquivos: ${DIST})`));
  return servidor;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const servidor = iniciar();
  for (const sinal of ["SIGTERM", "SIGINT"]) process.on(sinal, () => servidor.close(() => process.exit(0)));
}
