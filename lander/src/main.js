import { iniciarJogo } from "./jogo.js";
import { BASE } from "./comum/base.js";
import { lerNome, salvarNome } from "./comum/nome.js";

if (!document.querySelector?.('meta[name="viewport"]')) {
  const meta = document.createElement("meta");
  meta.name = "viewport";
  meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no";
  document.head?.append(meta);
}
document.body.style.cssText = "margin:0;overflow:hidden;background:#05060f;color:#fff;font-family:sans-serif";

const fases = await (await fetch(`${BASE}fases/lista.json`, { cache: "no-store" })).json();
const escolhida = new URLSearchParams(location.search).get("fase");
const indice = fases.findIndex((f) => f.pasta === escolhida);
const espectador = new URLSearchParams(location.search).get("modo") === "espectador";

if (indice >= 0) {
  await iniciarJogo(fases[indice], fases[indice + 1], espectador);
} else {
  // menu de fases
  document.body.innerHTML =
    `<div style="height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">
       <h1>Lander</h1></div>`;
  const menu = document.body.firstElementChild;
  const nome = document.createElement("label");
  nome.textContent = "Seu nome no multijogador ";
  const campo = document.createElement("input");
  campo.value = lerNome();
  campo.maxLength = 16;
  campo.style.cssText = "padding:6px;font-size:16px;width:150px";
  campo.addEventListener("input", () => salvarNome(campo.value));
  nome.append(campo);
  const dica = document.createElement("small");
  dica.textContent = "Quem abrir a mesma fase entra na mesma sala.";
  dica.style.opacity = "0.7";
  menu.append(nome, dica);
  for (const fase of fases) {
    const linha = document.createElement("div");
    linha.style.cssText = "display:flex;gap:8px";
    const botao = document.createElement("button");
    botao.textContent = fase.nome;
    botao.style.cssText = "width:220px;padding:14px;font-size:18px;cursor:pointer";
    botao.addEventListener("click", () => (location.search = `?fase=${fase.pasta}`));
    const ver = document.createElement("button");
    ver.textContent = "Modo espectador";
    ver.title = "Câmera parada vendo a fase inteira, sem nave";
    ver.style.cssText = "padding:14px;font-size:14px;cursor:pointer";
    ver.addEventListener("click", () => (location.search = `?fase=${fase.pasta}&modo=espectador`));
    linha.append(botao, ver);
    menu.append(linha);
  }
}
