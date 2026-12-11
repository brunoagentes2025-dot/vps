import { BASE } from "./base.js";
import { TransformNode, MeshBuilder, StandardMaterial, Color3, DynamicTexture, Mesh,
  Quaternion, Vector3 } from "@babylonjs/core";

const CIMA = new Vector3(0, 1, 0);
const BAIXO = new Vector3(0, -1, 0);
const ENVIO_MS = 50;      // 20 envios por segundo
const PULO = 8;           // além desta distância (m) a nave do outro "teleporta" em vez de deslizar
const ANTECIPA_MAX = 0.25; // até quantos segundos a posição é estimada pela velocidade

const arred = (v) => Math.round(v * 1000) / 1000;
const cor = (id) => `hsl(${(id * 67) % 360}, 80%, 65%)`;

export function criarMulti({ scene, nave, cfg, veiculo, corpo, fase, modelo, nome, espectador = false, efeitos = null, colisao = null }) {
  const T = cfg.tamanho;
  const remotos = new Map();
  const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${BASE}jogo`;
  let ws = null, ligado = false, meuId = null, tentativas = 0, semReconexao = false;
  let timerPing = null, timerReconexao = null, proximoEnvio = 0, aviso = "";

  const chamaMat = new StandardMaterial("chamaRemotaMat", scene);
  chamaMat.disableLighting = true;

  // ---------- naves dos outros jogadores ----------
  function pintarRotulo(r) {
    const ctx = r.textura.getContext();
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 20, 512, 88);
    ctx.font = "bold 60px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = cor(r.id);
    ctx.fillText(r.nome, 256, 66);
    r.textura.update();
  }

  function criarRemoto(id, nomeRemoto) {
    const raiz = new TransformNode("remoto" + id, scene);
    raiz.rotationQuaternion = Quaternion.Identity();
    let feito = false;
    if (modelo) {
      try {
        // cópias leves do modelo da nave (o Gas_Nave é só o tanque invisível)
        modelo.instantiateHierarchy(raiz, undefined, (origem, copia) => {
          if (/^gas[ _]?nave/i.test(origem.name)) copia.setEnabled(false);
        });
        feito = true;
      } catch (erro) {
        console.warn("não foi possível copiar o modelo da nave para o outro jogador", erro);
      }
    }
    if (!feito) {
      const cubo = MeshBuilder.CreateBox("remotoCubo" + id, { size: T }, scene);
      const mat = new StandardMaterial("remotoMat" + id, scene);
      mat.diffuseColor = Color3.FromHexString("#4aa3ff");
      cubo.material = mat;
      cubo.parent = raiz;
    }

    const corpos = raiz.getChildMeshes(false); // só o modelo; as chamas vêm depois

    // uma chama para cada foguete do veículo (a ordem é a mesma nas duas pontas)
    const chamas = veiculo.jatos.map((j) => {
      const c = MeshBuilder.CreateCylinder("chamaRemota", {
        height: T * j.tam, diameterTop: T * j.tam * 0.5, diameterBottom: 0 }, scene);
      c.material = chamaMat;
      c.parent = raiz;
      c.isPickable = false;
      c.rotationQuaternion = Quaternion.Identity();
      c.setEnabled(false);
      return c;
    });

    const textura = new DynamicTexture("rotulo" + id, { width: 512, height: 128 }, scene, false);
    textura.hasAlpha = true;
    const rotulo = MeshBuilder.CreatePlane("rotulo" + id, { width: 3 * T, height: 0.75 * T }, scene);
    const mat = new StandardMaterial("rotuloMat" + id, scene);
    mat.diffuseTexture = textura;
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.fogEnabled = false;
    rotulo.material = mat;
    rotulo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    rotulo.isPickable = false;
    rotulo.renderingGroupId = 1; // o nome aparece mesmo atrás de uma rocha

    const fx = efeitos?.novoRemoto({ chamas, corpos }) ?? null;
    const r = { id, nome: nomeRemoto, raiz, chamas, fx, textura, rotulo, jatos: 0, combustivel: 1,
      alvoP: new Vector3(), alvoQ: Quaternion.Identity(), vel: new Vector3(), recebido: 0, primeiro: true };
    raiz.setEnabled(false);       // só aparece quando chegar o primeiro estado
    rotulo.setEnabled(false);
    pintarRotulo(r);
    remotos.set(id, r);
    return r;
  }

  function garantir(id, nomeRemoto) {
    const r = remotos.get(id) ?? criarRemoto(id, nomeRemoto ?? "?");
    if (nomeRemoto && nomeRemoto !== r.nome) {
      r.nome = nomeRemoto;
      pintarRotulo(r);
    }
    return r;
  }

  function remover(id) {
    const r = remotos.get(id);
    if (!r) return;
    r.fx?.dispose();
    r.rotulo.dispose(false, true);
    r.raiz.dispose(false, true);
    remotos.delete(id);
  }

  const limparRemotos = () => [...remotos.keys()].forEach(remover);

  // ---------- rede ----------
  function tratar(m) {
    if (m.t === "bemvindo") {
      meuId = m.id;
      tentativas = 0;
      aviso = "";
      for (const j of m.jogadores) garantir(j.id, j.nome);
    } else if (m.t === "entrou") {
      garantir(m.id, m.nome);
    } else if (m.t === "saiu") {
      remover(m.id);
    } else if (m.t === "cheia") {
      semReconexao = true;
      aviso = "sala cheia";
    } else if (m.t === "mundo" && Array.isArray(m.n)) {
      for (const n of m.n) {
        const r = garantir(n.id);
        r.alvoP.set(n.p[0], n.p[1], n.p[2]);
        r.alvoQ.set(n.q[0], n.q[1], n.q[2], n.q[3]);
        r.vel.set(n.v[0], n.v[1], n.v[2]);
        r.jatos = n.j;
        r.combustivel = n.c;
        r.recebido = performance.now();
      }
    }
  }

  function reagendar() {
    if (!ligado || semReconexao) return;
    aviso = "sem servidor, tentando de novo";
    clearTimeout(timerReconexao);
    timerReconexao = setTimeout(conectar, Math.min(2000 + tentativas++ * 1000, 8000));
  }

  function conectar() {
    if (!ligado || ws) return;
    let socket;
    try { socket = new WebSocket(url); } catch { return reagendar(); }
    ws = socket;
    socket.onopen = () => {
      socket.send(JSON.stringify({ t: "entrar", fase: fase.pasta, nome, espectador }));
      timerPing = setInterval(() => socket.readyState === 1 && socket.send('{"t":"ping"}'), 5000);
    };
    socket.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m && typeof m === "object") tratar(m);
    };
    socket.onerror = () => {};
    socket.onclose = () => {
      clearInterval(timerPing);
      if (ws === socket) ws = null;
      meuId = null;
      limparRemotos();
      reagendar();
    };
  }

  function desconectar() {
    clearTimeout(timerReconexao);
    clearInterval(timerPing);
    const socket = ws;
    ws = null;
    meuId = null;
    if (socket) { socket.onclose = null; socket.close(); }
    limparRemotos();
  }

  // ---------- a cada quadro ----------
  function enviar(agora) {
    if (espectador || !ws || ws.readyState !== 1 || meuId === null || agora < proximoEnvio) return;
    proximoEnvio = agora + ENVIO_MS;
    const q = nave.rotationQuaternion;
    ws.send(JSON.stringify({
      t: "estado",
      p: [arred(nave.position.x), arred(nave.position.y), arred(nave.position.z)],
      q: [arred(q.x), arred(q.y), arred(q.z), arred(q.w)],
      v: [arred(corpo.vel.x), arred(corpo.vel.y), arred(corpo.vel.z)],
      j: veiculo.jatos.reduce((bits, j, i) => bits | (j.ligado ? 1 << i : 0), 0),
      c: Math.min(Math.max(veiculo.combustivel / cfg.foguete.pesoCombustivel, 0), 1),
    }));
  }

  function mostrar(r, dt, agora, camera) {
    if (!r.recebido) return; // ainda sem estado
    const antecipa = Math.min((agora - r.recebido) / 1000, ANTECIPA_MAX);
    const alvo = r.alvoP.add(r.vel.scale(antecipa));
    if (r.primeiro || Vector3.Distance(r.raiz.position, alvo) > PULO) {
      r.raiz.position.copyFrom(alvo);
      r.raiz.rotationQuaternion.copyFrom(r.alvoQ);
      r.primeiro = false;
      r.raiz.setEnabled(true);
      r.rotulo.setEnabled(true);
    } else {
      const k = 1 - Math.exp(-dt * 18);
      r.raiz.position = Vector3.Lerp(r.raiz.position, alvo, k);
      r.raiz.rotationQuaternion = Quaternion.Slerp(r.raiz.rotationQuaternion, r.alvoQ, k);
    }

    // o nome acompanha a nave e cresce com a distância para continuar legível
    r.rotulo.position = r.raiz.position.add(new Vector3(0, T * 1.4, 0));
    const olho = camera ?? scene.activeCamera;
    if (olho) r.rotulo.scaling.setAll(Math.max(1, Vector3.Distance(olho.position, r.raiz.position) / 12));

    // fogo, poeira e brilho como na nave do jogador
    if (r.fx) {
      const chao = colisao?.lancar(r.raiz.position, BAIXO, 1000) ?? null;
      r.fx.atualizar(r.raiz.position, r.raiz.rotationQuaternion, r.jatos, chao);
    }

    // chamas: mesma geometria dos foguetes do veículo local
    chamaMat.emissiveColor = Color3.FromHexString(cfg.chama.cor);
    chamaMat.alpha = 1 - cfg.chama.transparencia;
    veiculo.jatos.forEach((j, i) => {
      const chama = r.chamas[i];
      const ligada = !!((r.jatos >> i) & 1) && cfg.ligar.chama && cfg.chama.transparencia < 1;
      chama.setEnabled(ligada);
      if (!ligada) return;
      const comprimento = 0.8 + Math.random() * 0.4;
      const largura = cfg.chama.raio / (0.25 * T);
      const altura = (cfg.chama.altura / T) * comprimento;
      Quaternion.FromUnitVectorsToRef(CIMA, j.empurrao, chama.rotationQuaternion);
      chama.scaling.set(largura, altura, largura);
      chama.position = j.bocal.subtract(j.empurrao.scale((altura * T * j.tam) / 2));
    });
  }

  return {
    // chame quando a caixa "Multijogador" do painel mudar (e uma vez ao iniciar)
    configurar() {
      const quer = !!cfg.ligar.multi;
      if (quer && !ligado) {
        ligado = true;
        semReconexao = false;
        tentativas = 0;
        conectar();
      } else if (!quer && ligado) {
        ligado = false;
        aviso = "";
        desconectar();
      }
    },

    atualizar(dt, camera) {
      if (!ligado) return;
      const agora = performance.now();
      enviar(agora);
      for (const r of remotos.values()) mostrar(r, dt, agora, camera);
    },

    texto() {
      if (!ligado) return "Multijogador: desligado";
      if (meuId === null) return `Multijogador: ${aviso || "conectando..."}`;
      if (espectador) return `Espectador: ${remotos.size} piloto(s) na sala${remotos.size ? " | " + [...remotos.values()].map((r) => r.nome).join(", ") : ""}`;
      if (!remotos.size) return "Multijogador: sozinho na sala (esperando outro jogador)";
      return `Multijogador: ${remotos.size + 1} na sala | com ${[...remotos.values()].map((r) => r.nome).join(", ")}`;
    },

    jogadores: () => remotos,
  };
}
