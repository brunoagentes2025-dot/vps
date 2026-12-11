import { salvarConfig } from "./config.js";

// caminho no config, rótulo, mínimo, máximo, passo
const CONTROLES = [
  ["modo2d", "Modo 2.5D"],
  ["gravidade", "Gravidade", 0, 12, 0.01],
  ["densidade", "Densidade do ar (kg/m³)", 0, 2, 0.1],
  ["foguete.pesoNave", "Peso da nave (kg)", "peso"],
  ["foguete.pesoCombustivel", "Peso do combustível (kg)", "peso"],
  ["foguete.consumo", "Consumo de combustível (%)", 0, 100, 1],
  ["foguete.abastecimento", "Abastecimento (kg/s por nível do Gas)", 0, 3000, 50],
  ["foguete.empuxo", "Força do foguete de baixo", 0, 70, 0.01],
  ["foguete.lateral", "Foguetes laterais", 0, 15, 0.01],
  ["foguete.anguloLateral", "Ângulo dos laterais (90 = como está; 0 fogo p/ cima, 180 p/ baixo)", 0, 180, 1],
  ["ligar.tanque", "Mostrar tanque e centro de gravidade"],
  ["ligar.raioX", "Tanque por cima de tudo (raio-x)"],
  ["transparenciaNave", "Transparência da nave", 0, 0.9, 0.05],
  ["bolinha.tamanho", "Bolinha: tamanho (m)", 0.02, 1, 0.01],
  ["bolinha.cor", "Bolinha: cor", "cor"],
  ["bolinha.alpha", "Bolinha: alpha (opacidade)", 0, 1, 0.05],
  ["ligar.riscos", "Mostrar os riscos de alinhamento"],
  ["bolinha.alphaRisco", "Riscos: opacidade", 0, 1, 0.05],
  ["ligar.centro", "Centro de gravidade afeta o voo"],
  ["ligar.torque", "Jatos fora do centro giram a nave"],
  ["foguete.torque", "Força do giro", 0, 1, 0.01],
  ["foguete.alturaLaterais", "Altura dos laterais (-0,5 base, 0,5 topo)", -0.5, 0.5, 0.05],
  ["ligar.fogoPelaBoca", "Fogo sai pela boca grande do cone (desmarcado: pela ponta)"],
  ["foguete.estabiliza", "Estabilizador", 0, 20, 0.5],
  ["fisica.quique", "Quique", 0, 1, 0.05],
  ["fisica.atrito", "Atrito", 0, 2, 0.05],
  ["camera.distancia", "Câmera: distância", 2, 40, 0.5],
  ["camera.zoomBase", "Zoom na base", 1, 10, 0.5],
  ["camera.zoomLonge", "Afastamento no voo", 1, 15, 0.5],
  ["camera.baseLonge", "Distância p/ afastar", 1, 100, 1],
  ["camera.tempoZoom", "Tempo da troca de zoom (s)", 0, 8, 0.1],
  ["camera.sensibilidade", "Mouse", 0.0005, 0.01, 0.0005],
  ["sol.direcao.x", "Sol X", -1, 1, 0.05],
  ["sol.direcao.y", "Sol altura", -1, -0.1, 0.05],
  ["sol.direcao.z", "Sol Z", -1, 1, 0.05],
  ["sol.forca", "Força do sol", 0, 8, 0.1],
  ["sol.ambiente", "Luz ambiente", 0, 2, 0.05],
  ["sol.cor", "Cor do sol", "cor"],
  ["corCeu", "Cor do céu (sem ceu.jpg)", "cor"],
  ["volume", "Volume", 0, 1, 0.05],
  ["#Câmera do espectador (parada, olha para o centro da fase)"],
  ["espectador.x", "Espectador X", -3000, 3000, 1],
  ["espectador.y", "Espectador Y (altura)", -3000, 3000, 1],
  ["espectador.z", "Espectador Z", -3000, 3000, 1],
  ["espectador.fov", "Espectador FOV (graus)", 10, 120, 1],
  ["#Multijogador"],
  ["ligar.multi", "Multijogador (liga e desliga na hora)"],
  ["#Sombra"],
  ["ligar.sombra", "Ligar sombra"],
  ["sombra.tipo", "Tipo", ["dura", "suave", "realista"]],
  ["sombra.resolucao", "Resolução", [512, 1024, 2048, 4096]],
  ["sombra.borrado", "Borrado (só no realista)", 0, 0.5, 0.01],
  ["sombra.intensidade", "Intensidade", 0, 1, 0.05],
  ["sombra.distancia", "Distância", 20, 300, 5],
  ["#Sombra falsa (mancha embaixo da nave, bem mais leve)"],
  ["ligar.sombraFalsa", "Ligar sombra falsa"],
  ["ligar.sombraNave", "Ligar sombra real das naves (pesada)"],
  ["sombraFalsa.tamanho", "Tamanho (m)", 0.5, 12, 0.1],
  ["sombraFalsa.centro", "Opacidade no meio", 0, 1, 0.05],
  ["sombraFalsa.borda", "Opacidade na borda", 0, 1, 0.05],
  ["sombraFalsa.suavidade", "Parte cheia no meio (0 = degradê total)", 0, 0.95, 0.05],
  ["sombraFalsa.cor", "Cor", "cor"],
  ["sombraFalsa.alturaInicio", "Altura onde começa a sumir (m)", 0, 100, 1],
  ["sombraFalsa.distancia", "Altura onde some de vez (m)", 2, 200, 1],
  ["sombraFalsa.curva", "Curva do sumiço (1 reta, 2 some tarde, 0.5 some cedo)", 0.2, 4, 0.1],
  ["sombraFalsa.crescer", "Cresce com a altura", 0, 2, 0.05],
  ["ligar.sombraApaga", "Foguete aceso apaga a sombra perto dele"],
  ["sombraFalsa.apagaJatos", "Qual foguete apaga", ["baixo", "qualquer"]],
  ["sombraFalsa.apagaRaio", "Raio (x tamanho da sombra)", 0.2, 4, 0.1],
  ["sombraFalsa.apagaTempo", "Tempo para apagar/voltar (s)", 0, 3, 0.05],
  ["sombraFalsa.apagaForca", "Quanto apaga (1 = some toda)", 0, 1, 0.05],
  ["#Texturas da fase"],
  ["ligar.texturas", "Ligar texturas (imagens) da fase"],
  ["ligar.ceu", "Ligar imagem do céu (ceu.jpg)"],
  ["#Imagem"],
  ["ligar.imagem", "Ligar ajustes de imagem"],
  ["imagem.contraste", "Contraste", 0.5, 2.5, 0.05],
  ["imagem.exposicao", "Exposição", 0.2, 2.5, 0.05],
  ["imagem.vinheta", "Vinheta", 0, 10, 0.5],
  ["#Névoa"],
  ["ligar.nevoa", "Ligar névoa"],
  ["nevoa.densidade", "Densidade", 0, 0.03, 0.0005],
  ["nevoa.cor", "Cor", "cor"],
  ["#Chama simples (cone)"],
  ["ligar.chama", "Ligar fogo simples"],
  ["chama.raio", "Raio (m)", 0.01, 1.5, 0.01],
  ["chama.altura", "Altura (m)", 0.05, 5, 0.05],
  ["chama.cor", "Cor", "cor"],
  ["chama.transparencia", "Transparência", 0, 1, 0.05],
  ["#Efeitos"],
  ["ligar.fogo", "Ligar fogo de partículas"],
  ["efeitos.fogo", "Fogo (partículas)", 0, 3, 0.1],
  ["efeitos.sensBaixo", "Partículas x força (baixo)", 0, 2, 0.05],
  ["efeitos.sensLateral", "Partículas x força (laterais)", 0, 2, 0.05],
  ["efeitos.luz", "Luz do foguete", 0, 100, 1],
  ["efeitos.brilho", "Brilho da chama", 0, 2, 0.05],
  ["ligar.poeira", "Ligar poeira"],
  ["efeitos.poeira", "Poeira", 0, 3, 0.1],
  ["efeitos.alturaPoeira", "Altura que levanta poeira", 1, 20, 0.5],
  ["efeitos.corPoeira", "Cor da poeira", "cor"],
];

export function criarPainel(pasta, cfg, aoMudar) {
  const painel = document.createElement("div");
  painel.style.cssText =
    "position:fixed;top:10px;right:10px;width:300px;max-height:90vh;overflow:auto;display:none;" +
    "background:#000c;color:#fff;font:13px sans-serif;padding:10px;border-radius:8px";

  for (const [caminho, rotulo, min, max, passo] of CONTROLES) {
    if (caminho.startsWith("#")) {
      const titulo = document.createElement("h4");
      titulo.textContent = caminho.slice(1);
      titulo.style.cssText = "margin:12px 0 6px;border-bottom:1px solid #444";
      painel.append(titulo);
      continue;
    }
    const partes = caminho.split(".");
    const chave = partes.pop();
    const alvo = partes.reduce((o, k) => o[k], cfg);
    const linha = document.createElement("div");
    linha.style.cssText = "display:block;margin-bottom:6px";
    const texto = document.createElement("span");
    const campo = document.createElement(Array.isArray(min) ? "select" : "input");
    if (Array.isArray(min)) {
      for (const opcao of min) campo.append(new Option(opcao, opcao));
      campo.value = alvo[chave];
    } else if (typeof alvo[chave] === "boolean") {
      campo.type = "checkbox";
      campo.checked = alvo[chave];
    } else if (min === "peso") {
      campo.type = "text";
      campo.inputMode = "numeric";
      campo.value = alvo[chave].toLocaleString("pt-BR");
      campo.style.width = "100%";
    } else if (min === "cor") {
      campo.type = "color";
      campo.value = alvo[chave];
    } else {
      Object.assign(campo, { type: "range", min, max, step: passo, value: alvo[chave] });
      campo.style.width = "100%";
    }
    const mostrar = () =>
      (texto.textContent = campo.type === "range" ? `${rotulo}: ${alvo[chave]} ` : `${rotulo} `);
    // o peso só vale ao apertar Enter ou sair do campo
    campo.addEventListener(campo.type === "text" ? "change" : "input", () => {
      if (campo.type === "text") {
        const kg = Number(campo.value.split(",")[0].replace(/\D/g, ""));
        if (kg > 0) alvo[chave] = kg;
        campo.value = alvo[chave].toLocaleString("pt-BR");
        return aoMudar(caminho);
      }
      alvo[chave] = campo.type === "checkbox" ? campo.checked
        : campo.type === "color" || (Array.isArray(min) && typeof min[0] === "string") ? campo.value
        : Number(campo.value);
      mostrar();
      aoMudar(caminho);
    });
    campo.addEventListener("change", () => campo.blur()); // devolve o teclado ao jogo
    campo.addEventListener("keydown", (e) => e.key === "Enter" && campo.blur());
    mostrar();
    if (campo.type !== "range") {
      linha.append(texto, campo);
    } else {
      // botões - e + andam um passo do slider
      const botaoPasso = (sinal, acao) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = sinal;
        b.style.cssText = "width:22px;height:22px;flex:none;cursor:pointer;background:#000;" +
          "color:#999;border:1px solid #333;border-radius:4px";
        const pintar = (fundo, texto) => Object.assign(b.style, { background: fundo, color: texto });
        b.addEventListener("mouseenter", () => pintar("#1e6fd9", "#fff"));
        b.addEventListener("mouseleave", () => pintar("#000", "#999"));
        b.addEventListener("click", (e) => {
          e.preventDefault();
          campo[acao]();
          campo.dispatchEvent(new Event("input"));
          b.blur(); // para o Espaço não repetir o clique
        });
        return b;
      };
      const fileira = document.createElement("span");
      fileira.style.cssText = "display:flex;gap:6px;align-items:center";
      fileira.append(botaoPasso("-", "stepDown"), campo, botaoPasso("+", "stepUp"));
      linha.append(texto, fileira);
    }
    painel.append(linha);
  }

  const botao = document.createElement("button");
  botao.textContent = "Salvar na pasta da fase";
  botao.addEventListener("click", async () => {
    const ok = await salvarConfig(pasta, cfg).catch(() => false);
    botao.textContent = ok ? "Salvo!" : "Não salvou (npm run dev está ligado?)";
    setTimeout(() => (botao.textContent = "Salvar na pasta da fase"), 2000);
    botao.blur();
  });
  painel.append(botao);
  document.body.append(painel);

  return () => {
    const abrir = painel.style.display === "none";
    painel.style.display = abrir ? "block" : "none";
    if (abrir) document.exitPointerLock();
  };
}
