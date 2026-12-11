import padrao from "./padrao.json";
import { BASE } from "./base.js";

// o navegador recebe a página HTML quando o arquivo não existe, por isso o teste do tipo
export async function existe(url) {
  const r = await fetch(url, { method: "HEAD", cache: "no-store" });
  return r.ok && !(r.headers.get("content-type") ?? "").includes("text/html");
}

function juntar(base, novo) {
  for (const [k, v] of Object.entries(novo)) {
    if (v && typeof v === "object" && base[k]) juntar(base[k], v);
    else base[k] = v;
  }
  return base;
}

export async function carregarConfig(pasta) {
  const cfg = structuredClone(padrao);
  const url = `${BASE}fases/${pasta}/config.json`;
  if (await existe(url)) juntar(cfg, await (await fetch(url, { cache: "no-store" })).json());
  return cfg;
}

export async function salvarConfig(pasta, cfg) {
  const r = await fetch(`${BASE}api/salvar?fase=${pasta}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cfg),
  });
  return r.ok;
}
