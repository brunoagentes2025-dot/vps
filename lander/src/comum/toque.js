// controles na tela para celular e tablet: botões embaixo, arrastar para girar a câmera
const VERMELHO = "#ff2d2d";

export function celular() {
  const forcar = new URLSearchParams(location.search).get("toque") === "1"; // para testar no computador
  return forcar || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
}

export function criarToque({ teclas, cfg, canvas, camera, reiniciar, abrirPainel, sair }) {
  const principal = () => (cfg.modo2d ? "KeyW" : "Space"); // o mesmo que o teclado
  const apertados = new Map(); // botão -> teclas que ele segura

  function atualizarTeclas(codigos) {
    for (const c of codigos) {
      teclas[c] = [...apertados.values()].some((lista) => lista.includes(c));
    }
  }

  function botao(rotulo, codigos, estilo) {
    const b = document.createElement("div");
    b.textContent = rotulo;
    b.style.cssText =
      `position:fixed;bottom:12px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;` +
      `height:min(24vh,130px);border:3px solid ${VERMELHO};border-radius:14px;color:#fff;font:bold 15px sans-serif;` +
      `text-shadow:0 0 3px #000;background:#0000;user-select:none;-webkit-user-select:none;touch-action:none;` +
      `-webkit-tap-highlight-color:transparent;z-index:5;${estilo}`;
    const lista = () => (typeof codigos === "function" ? codigos() : codigos);
    const apertar = (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      apertados.set(b, lista());
      b.style.background = VERMELHO; // apertado: tudo vermelho
      atualizarTeclas(lista());
    };
    const soltar = (e) => {
      e.preventDefault();
      const antes = apertados.get(b) ?? lista();
      apertados.delete(b);
      b.style.background = "#0000";
      atualizarTeclas(antes);
      if (typeof codigos === "function") atualizarTeclas(["KeyW", "Space"]); // trocou de modo com o botão apertado
    };
    b.addEventListener("pointerdown", apertar);
    for (const tipo of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(tipo, soltar);
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    document.body.append(b);
    return b;
  }

  // lado esquerdo: foguete principal
  botao("PRINCIPAL", () => [principal()], "left:12px;width:min(34vw,220px);");
  // lado direito: foguete esquerdo, os dois, foguete direito
  const L = "min(17vw,115px)";
  botao("ESQ", ["KeyA"], `right:calc(${L} * 2 + 36px);width:${L};`);
  botao("AMBOS", ["KeyA", "KeyD"], `right:calc(${L} + 24px);width:${L};`);
  botao("DIR", ["KeyD"], `right:12px;width:${L};`);

  // botões pequenos no alto da tela
  const alto = document.createElement("div");
  alto.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:5";
  for (const [texto, acao] of [["Reiniciar", reiniciar], ["Regulagens", abrirPainel], ["Menu", sair]]) {
    const b = document.createElement("button");
    b.textContent = texto;
    b.style.cssText = `padding:8px 10px;font:13px sans-serif;color:#fff;background:#0008;border:1px solid ${VERMELHO};` +
      "border-radius:8px;touch-action:manipulation";
    b.addEventListener("click", acao);
    alto.append(b);
  }
  document.body.append(alto);

  // um dedo arrastando em qualquer lugar livre da tela gira a câmera (como o mouse)
  let dedo = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || dedo) return;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dedo || e.pointerId !== dedo.id) return;
    camera.girar((e.clientX - dedo.x) * 1.5, (e.clientY - dedo.y) * 1.5, cfg.camera.sensibilidade);
    dedo.x = e.clientX;
    dedo.y = e.clientY;
  });
  for (const tipo of ["pointerup", "pointercancel"])
    canvas.addEventListener(tipo, (e) => { if (dedo && e.pointerId === dedo.id) dedo = null; });
  canvas.style.touchAction = "none";

  // soltar tudo se a tela perder o foco
  addEventListener("blur", () => {
    apertados.clear();
    atualizarTeclas(["KeyW", "Space", "KeyA", "KeyD"]);
  });
}
