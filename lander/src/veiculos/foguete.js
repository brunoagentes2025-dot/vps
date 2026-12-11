import { Vector3, Quaternion, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { teclaDoCone } from "../comum/bocais.js";

const CIMA = new Vector3(0, 1, 0);
const PESO_REFERENCIA = 100000; // kg em que a força do painel vale como está
const ARRASTO_BASE = 0.25;      // quanto o ar freia em baixa velocidade
const ARRASTO_RAPIDO = 0.05;    // freio extra que cresce com a velocidade
const QUEIMA_MAXIMA = 2000;     // kg/s do foguete de baixo com consumo em 100%

export function criarFoguete({ scene, nave, corpo, cfg, teclas, camera, plano, bocais = {}, orient }) {
  const T = cfg.tamanho;
  const f = cfg.foguete; // lido a cada quadro, então o painel vale na hora
  const chamaMat = new StandardMaterial("chamaMat", scene);
  chamaMat.disableLighting = true;
  let corAtual = "";
  // aplica cor e transparência do painel
  function pintarChama() {
    const c = cfg.chama;
    if (c.cor !== corAtual) chamaMat.emissiveColor = Color3.FromHexString((corAtual = c.cor));
    chamaMat.alpha = 1 - c.transparencia;
  }

  function novoJato(tecla, dir, baixo, gasto, tam, cone = null, nome = "") {
    const chama = MeshBuilder.CreateCylinder("chama" + tecla,
      { height: T * tam, diameterTop: T * tam * 0.5, diameterBottom: 0 }, scene);
    chama.material = chamaMat;
    chama.parent = nave;
    chama.isPickable = false;
    chama.rotationQuaternion = Quaternion.Identity();
    Quaternion.FromUnitVectorsToRef(CIMA, dir, chama.rotationQuaternion);
    return { tecla, dir, baixo, gasto, tam, chama, ligado: false, cone, nome,
      empurrao: dir.clone(), bocal: dir.scale(-T / 2) };
  }

  // o de baixo vem sempre primeiro (o som usa jatos[0]); Jato_Principal, se existir, define o bocal dele
  const jatos = [novoJato("KeyW", CIMA.clone(), true, 1, 1, bocais.principal ?? null)];
  const conesLaterais = ["left", "right", "front", "rear"].filter((n) => bocais[n]);
  if (conesLaterais.length) {
    // cada cone do Blender vira um jato; a tecla sai da direção para onde ele empurra
    for (const nome of conesLaterais) {
      const { tecla, dir } = teclaDoCone(bocais[nome], nome, orient, cfg.ligar.fogoPelaBoca);
      jatos.push(novoJato(tecla, new Vector3(...dir), false, 0.375, 0.6, bocais[nome], nome));
    }
  } else {
    for (const [tecla, dir] of [["Space", new Vector3(0, 0, 1)], ["KeyS", new Vector3(0, 0, -1)],
      ["KeyA", new Vector3(1, 0, 0)], ["KeyD", new Vector3(-1, 0, 0)]]) {
      jatos.push(novoJato(tecla, dir, false, 0.375, 0.6));
    }
  }

  let tanque = 0; // tempo restante de contato com o posto

  // teclas: no 2.5D, W é o foguete de baixo; no 3D, Espaço é o principal e W o que empurra para a frente
  const TROCA_3D = { KeyW: "Space", Space: "KeyW" };
  const teclaDe = (j) => (cfg.modo2d ? j.tecla : TROCA_3D[j.tecla] ?? j.tecla);

  // direção do empurrão e posição do bocal, no referencial do cubo
  function apontarJatos() {
    const angulo = (f.anguloLateral * Math.PI) / 180; // para onde sai o fogo: 0 = cima
    for (const j of jatos) {
      if (j.cone) {
        // posição e inclinação vêm do cone do Blender
        // "fogo" aponta da boca grande para a ponta; o fogo sai pela boca e o empurrão segue para a ponta
        const { saida, base, fogo } = j.cone;
        const boca = cfg.ligar.fogoPelaBoca;
        j.bocal = new Vector3(...(boca ? base : saida));
        let empurrao = new Vector3(...fogo).scale(boca ? 1 : -1);
        if (!j.baixo) {
          const lado = teclaDoCone(j.cone, j.nome, orient, boca);
          j.tecla = lado.tecla;
          j.dir = new Vector3(...lado.dir);
          // ângulo do painel: 90 = como foi modelado; mais ou menos inclina o fogo para baixo ou para cima
          const delta = ((f.anguloLateral - 90) * Math.PI) / 180;
          if (delta) {
            empurrao = empurrao.applyRotationQuaternion(Quaternion.RotationAxis(Vector3.Cross(j.dir, CIMA), delta));
          }
        }
        j.empurrao = empurrao;
        Quaternion.FromUnitVectorsToRef(CIMA, j.empurrao, j.chama.rotationQuaternion);
        continue;
      }
      if (j.baixo) continue;
      j.empurrao = j.dir.scale(Math.sin(angulo)).add(CIMA.scale(-Math.cos(angulo)));
      // afasta o bocal da face para a chama não entrar no cubo quando aponta para cima ou baixo
      j.bocal = j.dir.scale(-(T / 2 + cfg.chama.raio * j.tam * Math.abs(Math.cos(angulo))));
      j.bocal.y += f.alturaLaterais * T;
      Quaternion.FromUnitVectorsToRef(CIMA, j.empurrao, j.chama.rotationQuaternion);
    }
  }

  const veiculo = {
    jatos,
    abastecendo: null, // { nivel, vazao } enquanto encostado num Gas
    combustivel: f.pesoCombustivel, // em kg
    pesoTotal: () => f.pesoNave + veiculo.combustivel,
    // quantas vezes o foguete de baixo vence a gravidade (menos de 1 não decola)
    forcaSobrePeso: () => (f.empuxo * PESO_REFERENCIA) / Math.max(veiculo.pesoTotal(), 1) / cfg.gravidade,
    ajuda: () => cfg.modo2d
      ? "W: foguete de baixo | A/D: laterais"
      : "Espaço: foguete principal | W: frente | S: trás | A/D: laterais",

    reiniciar() {
      veiculo.combustivel = f.pesoCombustivel;
      veiculo.abastecendo = null;
      tanque = 0;
      for (const j of jatos) { j.ligado = false; j.chama.setEnabled(false); }
    },

    som: () => ({
      baixo: jatos[0].ligado,
      lateral: jatos.slice(1).some((j) => j.ligado),
    }),

    passo(dt) {
      pintarChama();
      apontarJatos();
      const acel = new Vector3(0, -cfg.gravidade, 0);
      let algum = false;
      for (const j of jatos) {
        let apertada = !!teclas[teclaDe(j)];
        const empurra = j.empurrao.applyRotationQuaternion(nave.rotationQuaternion);
        if (cfg.modo2d && !j.baixo) {
          // só vale o jato que empurra ao longo do trajeto; o lado dele decide a tecla
          const sentido = Vector3.Dot(j.dir.applyRotationQuaternion(nave.rotationQuaternion), plano.eixo);
          const naTela = sentido * Math.sign(Vector3.Dot(camera.direita(), plano.eixo) || 1);
          apertada = Math.abs(sentido) > 0.5 && !!teclas[naTela > 0 ? "KeyD" : "KeyA"];
        }
        j.ligado = apertada && veiculo.combustivel > 0;
        j.chama.setEnabled(j.ligado);
        j.chama.isVisible = cfg.ligar.chama && cfg.chama.transparencia < 1;
        if (!j.ligado) continue;
        algum = true;
        // mesma força, menos peso = mais aceleração
        const leveza = PESO_REFERENCIA / Math.max(veiculo.pesoTotal(), 1);
        acel.addInPlace(empurra.scale((j.baixo ? f.empuxo : f.lateral) * leveza));
        // giro: força aplicada fora do centro de gravidade (braço x força / inércia)
        if (cfg.ligar.torque) {
          const bocal = j.cone ? j.bocal : j.baixo ? CIMA.scale(-T / 2)
            : j.dir.scale(-T / 2).add(CIMA.scale(f.alturaLaterais * T));
          const braco = bocal.subtract(corpo.cg).applyRotationQuaternion(nave.rotationQuaternion);
          const giro = Vector3.Cross(braco, empurra.scale((j.baixo ? f.empuxo : f.lateral) * leveza));
          corpo.giro.addInPlace(giro.scale((6 / (T * T)) * f.torque * dt));
        }
        veiculo.combustivel = Math.max(veiculo.combustivel - j.gasto * QUEIMA_MAXIMA * (f.consumo / 100) * dt, 0);
        const comprimento = 0.8 + Math.random() * 0.4;
        // o cone foi criado com raio 0,25*T e altura T (vezes o tamanho do jato)
        const largura = cfg.chama.raio / (0.25 * T);
        const altura = (cfg.chama.altura / T) * comprimento;
        j.chama.scaling.set(largura, altura, largura);
        j.chama.position = j.bocal.subtract(j.empurrao.scale((altura * T * j.tam) / 2));
      }

      if (algum) {
        // estabilizador: mantém em pé
        const topo = CIMA.applyRotationQuaternion(nave.rotationQuaternion);
        let eixo = Vector3.Cross(topo, CIMA);
        if (topo.y < -0.9) eixo = camera.frente();
        corpo.giro.addInPlace(eixo.scale(f.estabiliza * dt));
        corpo.giro.scaleInPlace(1 - Math.min(f.estabiliza / 2, 3) * dt); // 0 = sem amortecer

        // no 3D, a frente acompanha a câmera
        if (!cfg.modo2d && topo.y > 0.5) {
          const fr = new Vector3(...orient.frente).applyRotationQuaternion(nave.rotationQuaternion);
          const erro = camera.rumo - Math.atan2(fr.x, fr.z);
          const volta = Math.atan2(Math.sin(erro), Math.cos(erro)) * Math.min(f.segueCamera * dt, 1);
          nave.rotationQuaternion = Quaternion.RotationAxis(CIMA, volta).multiply(nave.rotationQuaternion);
        }
      }
      // arrasto do ar: sem ar (0) a inércia não acaba; nave pesada perde menos velocidade
      const freio = cfg.densidade * (ARRASTO_BASE + ARRASTO_RAPIDO * corpo.vel.length()) *
        (PESO_REFERENCIA / Math.max(veiculo.pesoTotal(), 1));
      corpo.vel.scaleInPlace(Math.max(1 - freio * dt, 0));

      corpo.mover(acel, dt, plano.prender);

      // objetos Gas1, Gas2... Gas10: o número é a velocidade de abastecimento
      let nivel = 0;
      for (const { malha } of corpo.contatos) {
        const achado = /^gas[ _]?(\d+)/i.exec(malha.name);
        if (achado) nivel = Math.max(nivel, Number(achado[1]));
      }
      if (nivel) {
        veiculo.abastecendo = { nivel, vazao: nivel * f.abastecimento };
        tanque = 0.1; // tolera pequenos quiques
      } else if ((tanque -= dt) <= 0) {
        veiculo.abastecendo = null;
      }
      if (veiculo.abastecendo) {
        veiculo.combustivel = Math.min(
          veiculo.combustivel + veiculo.abastecendo.vazao * dt, f.pesoCombustivel);
      }
    },
  };
  return veiculo;
}
