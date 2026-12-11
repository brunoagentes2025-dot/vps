import { defineConfig } from "vite";
import { writeFile, readFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { aceitarWebSocket } from "./servidor/ws.js";
import { criarSalas } from "./servidor/salas.js";

// monta o menu com as pastas fase1, fase2... que existirem em public/fases
async function listarFases(publicDir) {
  const raiz = path.join(publicDir, "fases");
  const ler = async (arquivo, padrao) => {
    try {
      return JSON.parse(await readFile(path.join(raiz, arquivo), "utf8"));
    } catch {
      return padrao;
    }
  };
  const nomes = await ler("lista.json", []); // opcional: só para dar nomes
  const pastas = (await readdir(raiz, { withFileTypes: true }))
    .filter((p) => p.isDirectory() && /^fase\d+$/.test(p.name))
    .map((p) => p.name)
    .sort((a, b) => a.slice(4) - b.slice(4));
  return Promise.all(pastas.map(async (pasta) => {
    const config = await ler(`${pasta}/config.json`, {});
    const nome = config.nome ?? nomes.find((f) => f.pasta === pasta)?.nome ?? `Fase ${pasta.slice(4)}`;
    return { pasta, nome };
  }));
}

let ajustes;
const menuFases = {
  name: "menu-fases",
  configureServer(server) {
    server.middlewares.use("/fases/lista.json", async (req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(await listarFases(server.config.publicDir)));
    });
  },
  // ao publicar (npm run build), grava a lista pronta
  configResolved(config) {
    ajustes = config;
  },
  async closeBundle() {
    const { publicDir, root, build, command } = ajustes;
    if (command !== "build") return;
    const destino = path.resolve(root, build.outDir, "fases");
    await mkdir(destino, { recursive: true });
    await writeFile(path.join(destino, "lista.json"), JSON.stringify(await listarFases(publicDir)));
  },
};

// permite o painel do jogo gravar o config.json (só funciona com "npm run dev")
const salvarConfig = {
  name: "salvar-config",
  configureServer(server) {
    server.middlewares.use("/api/salvar", (req, res) => {
      const fase = new URL(req.url, "http://x").searchParams.get("fase");
      const mesmaOrigem = req.headers["content-type"] === "application/json";
      // com o jogo aberto na rede (--host), só este computador pode gravar os config.json
      const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
      if (req.method !== "POST" || !mesmaOrigem || !local || !/^fase\d+$/.test(fase ?? "")) {
        res.statusCode = 400;
        return res.end("pedido inválido");
      }
      let corpo = "";
      req.on("data", (p) => (corpo += p));
      req.on("end", async () => {
        try {
          const texto = JSON.stringify(JSON.parse(corpo), null, 2) + "\n";
          await writeFile(path.join(server.config.publicDir, "fases", fase, "config.json"), texto);
          res.end("ok");
        } catch (erro) {
          res.statusCode = 500;
          res.end(String(erro));
        }
      });
    });
  },
};

// multijogador: uma sala por fase, em ws://endereço-do-jogo/jogo (sobe junto com o npm run dev)
const multijogador = {
  name: "multijogador",
  configureServer(server) {
    if (!server.httpServer) return;
    const { aceitar } = criarSalas();
    aceitarWebSocket(server.httpServer, "/jogo", aceitar);
  },
};

// BASE=/lander/ npm run build publica o jogo em um subendereço (ex.: bigvox.com.br/lander)
export default defineConfig({ base: process.env.BASE ?? "/", build: { target: "esnext" }, plugins: [menuFases, salvarConfig, multijogador] });
