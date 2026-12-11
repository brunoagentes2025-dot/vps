import { Engine, Scene, HemisphericLight, DirectionalLight, MeshBuilder, StandardMaterial,
  Color3, Color4, Vector3, Quaternion, SceneLoader, CascadedShadowGenerator,
  SceneInstrumentation, PhotoDome } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { carregarConfig, existe } from "./comum/config.js";
import { criarColisao } from "./comum/colisao.js";
import { criarCorpo } from "./comum/corpo.js";
import { criarCamera } from "./comum/camera.js";
import { criarSom } from "./comum/som.js";
import { criarPainel } from "./comum/painel.js";
import { agrupar } from "./comum/agrupar.js";
import { criarZonas, ehZona } from "./comum/zonas.js";
import { criarTanque, centroDasPecas, tanqueDoModelo } from "./comum/tanque.js";
import { lerCone, orientar } from "./comum/bocais.js";
import { celular, criarToque } from "./comum/toque.js";
import { BASE } from "./comum/base.js";
import { criarTexturas } from "./comum/texturas.js";
import { criarMulti } from "./comum/multi.js";
import { lerNome } from "./comum/nome.js";
import { criarEfeitos } from "./comum/efeitos.js";
import { criarFoguete } from "./veiculos/foguete.js";

const VEICULOS = { foguete: criarFoguete }; // o carro entra aqui depois
const CIMA = new Vector3(0, 1, 0);

export async function iniciarJogo(fase, proxima, espectador = false) {
  const pasta = fase.pasta;
  const url = `${BASE}fases/${pasta}/`;
  const cfg = await carregarConfig(pasta);
  const T = cfg.tamanho;

  document.body.innerHTML = `
    <canvas id="tela" style="width:100vw;height:100vh;display:block"></canvas>
    <pre id="hud" style="pointer-events:none;position:fixed;top:10px;left:10px;margin:0;color:#fff;font-size:16px;text-shadow:0 0 3px #000">Carregando...</pre>`;
  const canvas = document.getElementById("tela");
  const hud = document.getElementById("hud");
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.useRightHandedSystem = true;

  const ambiente = new HemisphericLight("ambiente", CIMA, scene);
  const sol = new DirectionalLight("sol", new Vector3(0, -1, 0), scene);

  function cor(mesh, r, g, b) {
    const m = new StandardMaterial(mesh.name + "Mat", scene);
    m.diffuseColor = new Color3(r, g, b);
    mesh.material = m;
  }

  // cenário
  const avisos = [];
  if (await existe(url + "fase.glb")) {
    await SceneLoader.AppendAsync(url, "fase.glb", scene);
  } else {
    avisos.push(`Sem ${url}fase.glb: usando terreno provisório`);
    const chao = MeshBuilder.CreateGround("Terreno", { width: 80, height: 20 }, scene);
    cor(chao, 0.4, 0.4, 0.4);
    for (const [nome, x] of [["Start", -20], ["Finish", 20]]) {
      const base = MeshBuilder.CreateBox(nome, { width: 5, height: 0.4, depth: 5 }, scene);
      base.position.set(x, 0.2, 0);
      cor(base, 0.2, 0.7, 0.4);
    }
  }
  scene.lights.filter((l) => l !== sol && l !== ambiente).forEach((l) => l.setEnabled(false));

  const zonas = criarZonas(scene.meshes);
  // objetos "Zona..." só controlam a câmera: invisíveis e sem colisão
  for (const m of scene.meshes) if (ehZona(m.name)) { m.isVisible = false; m.isPickable = false; }

  // objetos chamados "Fundo" são só enfeite: sem colisão e sem sombra
  const cenario = new Set(scene.meshes.filter((m) => !/^fundo/i.test(m.name) && !ehZona(m.name)));

  let ceu = null;
  if (await existe(url + "ceu.jpg")) {
    ceu = new PhotoDome("ceu", url + "ceu.jpg", { size: 2000 }, scene);
    ceu.mesh.infiniteDistance = true;
    ceu.mesh.isPickable = false;
    ceu.mesh.applyFog = false;
  }

  // Start, Finish e o plano 2.5D
  function caixaDe(nome) {
    const m = [...cenario].find((m) => m.name.toLowerCase().startsWith(nome) && m.getTotalVertices() > 0);
    if (!m) return null;
    m.computeWorldMatrix(true);
    return m.getBoundingInfo().boundingBox;
  }
  const start = caixaDe("start");
  const finish = caixaDe("finish");
  if (!start) avisos.push("Não achei o objeto Start");
  if (!finish) avisos.push("Não achei o objeto Finish");

  const inicio = new Vector3(-10, 20, 0);
  if (start) {
    inicio.copyFrom(start.centerWorld);
    inicio.y = start.maximumWorld.y + T / 2 + 0.05;
  }
  const eixo = new Vector3(1, 0, 0);
  const normal = new Vector3(0, 0, 1);
  if (start && finish) {
    const caminho = finish.centerWorld.subtract(start.centerWorld);
    caminho.y = 0;
    eixo.copyFrom(caminho.normalize());
    normal.copyFrom(Vector3.Cross(eixo, CIMA));
  }

  // câmera do espectador: se a fase ainda não tem posição salva, enquadra a fase inteira
  const vista = new Vector3();
  {
    let min = null, max = null;
    for (const m of cenario) {
      if (!m.getTotalVertices()) continue;
      m.computeWorldMatrix(true);
      const b = m.getBoundingInfo().boundingBox;
      min = min ? Vector3.Minimize(min, b.minimumWorld) : b.minimumWorld.clone();
      max = max ? Vector3.Maximize(max, b.maximumWorld) : b.maximumWorld.clone();
    }
    if (min) vista.copyFrom(min.add(max).scale(0.5));
    const e = cfg.espectador;
    if (e.x === null || e.y === null || e.z === null) {
      const raio = min ? max.subtract(min).length() / 2 : 40;
      const dist = (raio * 1.1) / Math.tan((e.fov * Math.PI) / 360);
      const pos = vista.add(normal.scale(dist)).add(new Vector3(0, raio * 0.25, 0));
      e.x = Math.round(pos.x);
      e.y = Math.round(pos.y);
      e.z = Math.round(pos.z);
    }
  }

  // veículo: um cubo, ou o veiculo.glb por cima dele (a colisão continua sendo o cubo)
  const nave = MeshBuilder.CreateBox("nave", { size: T }, scene);
  cor(nave, 0.9, 0.6, 0.1);
  nave.rotationQuaternion = Quaternion.Identity();
  const partes = [nave];
  let estrutura = Vector3.Zero(); // centro de gravidade da nave sem combustível
  let modeloTanque = null;
  let raizModelo = null; // o veiculo.glb, para copiar nas naves dos outros jogadores
  const bocais = {}; // cones Jato_Principal, Jato_Left, Jato_Right, Jato_Front, Jato_Rear
  if (await existe(url + "veiculo.glb")) {
    const { meshes } = await SceneLoader.ImportMeshAsync("", url, "veiculo.glb", scene);
    const raiz = meshes[0];
    const { min, max } = raiz.getHierarchyBoundingVectors();
    const tam = max.subtract(min);
    const escala = T / Math.max(tam.x, tam.y, tam.z);
    const centro = min.add(max).scale(0.5 * escala);
    raiz.parent = nave;
    raiz.scaling.scaleInPlace(escala);
    raiz.position = centro.scale(-1);
    raizModelo = raiz;
    nave.isVisible = false;
    partes.push(...meshes);
    for (const n of [nave, ...nave.getDescendants()]) n.computeWorldMatrix(true);
    for (const nome of ["principal", "left", "right", "front", "rear"]) {
      const vertices = [];
      for (const m of meshes) {
        if (!new RegExp(`^jato[ _]?${nome}`, "i").test(m.name) || !m.getTotalVertices()) continue;
        const pos = m.getVerticesData("position");
        const mundo = m.getWorldMatrix();
        for (let i = 0; i < pos.length; i += 3) {
          const v = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), mundo);
          vertices.push([v.x, v.y, v.z]);
        }
      }
      if (vertices.length) bocais[nome] = lerCone(vertices);
    }
    estrutura = centroDasPecas(meshes); // a nave ainda está na origem
    modeloTanque = tanqueDoModelo(meshes);
  }

  // para onde o modelo aponta e qual eixo dele segue o trajeto no 2.5D (deduzido dos cones)
  const orient = orientar(bocais);

  // sombras
  const desenho = agrupar(cenario);
  const texturas = criarTexturas([...cenario, ...desenho], cfg);
  function aplicarTexturas() {
    texturas.aplicar();
    if (ceu) ceu.mesh.setEnabled(cfg.ligar.ceu !== false);
  }
  aplicarTexturas();
  const sombras = new CascadedShadowGenerator(1024, sol);
  sombras.numCascades = 2;
  sombras.shadowMaxZ = 100;
  sombras.bias = 0.005;
  sombras.normalBias = 0.02;
  for (const m of [...desenho, ...partes]) {
    if (!m.getTotalVertices() || (m === nave && partes.length > 1)) continue;
    if (/^gas[ _]?nave/i.test(m.name)) continue;
    const raio = m.getBoundingInfo().boundingSphere.radiusWorld;
    if (partes.includes(m) || raio >= cfg.sol.sombraMinima) sombras.addShadowCaster(m, false);
    (m.sourceMesh ?? m).receiveShadows = true;
  }

  function aplicarLuz() {
    const d = cfg.sol.direcao;
    sol.direction = new Vector3(d.x, d.y, d.z).normalize();
    sol.intensity = cfg.sol.forca;
    sol.diffuse = Color3.FromHexString(cfg.sol.cor);
    ambiente.intensity = cfg.sol.ambiente;
    const c = Color3.FromHexString(cfg.corCeu);
    scene.clearColor = new Color4(c.r, c.g, c.b, 1);
  }
  aplicarLuz();

  const colisao = criarColisao(cenario);
  const corpo = criarCorpo(nave, cfg, colisao);
  const camera = criarCamera({ scene, engine, canvas, nave, cfg, bases: zonas, espectador });

  const origem = inicio.clone();
  const plano = {
    eixo,
    prender() {
      if (!cfg.modo2d) return;
      const fora = Vector3.Dot(nave.position.subtract(origem), normal);
      nave.position.subtractInPlace(normal.scale(fora));
      corpo.vel.subtractInPlace(normal.scale(Vector3.Dot(corpo.vel, normal)));
      corpo.giro.copyFrom(normal.scale(Vector3.Dot(corpo.giro, normal)));
    },
  };

  const teclas = {};
  const criarVeiculo = VEICULOS[cfg.veiculo] ?? criarFoguete;
  const veiculo = criarVeiculo({ scene, nave, corpo, cfg, teclas, camera, plano, bocais, orient });
  const som = criarSom(cfg);
  const efeitos = criarEfeitos({ scene, nave, cfg, sol, sombras, jatos: veiculo.jatos ?? [] });
  // a sombra real da nave (minha e dos outros) pode ser ligada e desligada no painel
  efeitos.registrarCorpos(partes.filter((m) => m.getTotalVertices() && !(m === nave && partes.length > 1) && !/^gas[ _]?nave/i.test(m.name)));
  const tanque = criarTanque({ scene, nave, cfg, corpo, veiculo, estrutura, modelo: modeloTanque,
    carcaca: partes.length > 1 ? partes.slice(1) : [nave] });
  const multi = criarMulti({ scene, nave, cfg, veiculo, corpo, fase, modelo: raizModelo, nome: lerNome(), espectador, efeitos, colisao });
  let chegou = false;

  function reiniciar() {
    nave.position.copyFrom(inicio);
    corpo.vel.set(0, 0, 0);
    corpo.giro.set(0, 0, 0);
    const rumo = Math.atan2(eixo.x, eixo.z);
    // 3D: o nariz do modelo aponta para o Finish; 2.5D: o eixo esquerda-direita (ou o nariz, sem Left/Right) segue o trajeto
    const alvo = cfg.modo2d ? orient.eixo2d : orient.frente;
    nave.rotationQuaternion = Quaternion.RotationAxis(CIMA, rumo - Math.atan2(alvo[0], alvo[2]));
    veiculo.reiniciar();
    tanque.reiniciar();
    tanque.atualizar(0.016);
    chegou = false;
    camera.reiniciar(cfg.modo2d ? Math.atan2(-normal.x, -normal.z) : rumo);
  }

  const abrirPainel = criarPainel(pasta, cfg, (caminho) => {
    aplicarLuz();
    aplicarTexturas();
    efeitos.aplicar();
    if (caminho === "modo2d") reiniciar();
    if (caminho === "foguete.pesoCombustivel") veiculo.reiniciar(); // enche o tanque
    if (caminho === "ligar.multi") multi.configurar();
  });

  addEventListener("keydown", (e) => {
    if (e.target?.type === "text") return; // digitando no painel
    teclas[e.code] = true;
    if (e.code === "KeyR" && !espectador) reiniciar();
    if (e.code === "KeyP") abrirPainel();
    if (e.code === "KeyM") location.search = "";
    if (e.code === "KeyN" && chegou && proxima) location.search = `?fase=${proxima.pasta}`;
  });
  if (!espectador && celular()) {
    criarToque({ teclas, cfg, canvas, camera, reiniciar, abrirPainel, sair: () => (location.search = "") });
  }
  addEventListener("keyup", (e) => (teclas[e.code] = false));
  addEventListener("blur", () => Object.keys(teclas).forEach((k) => (teclas[k] = false)));
  addEventListener("resize", () => engine.resize());

  const medidor = new SceneInstrumentation(scene);
  let tempoFisica = 0;

  const kg = (v) => Math.round(v).toLocaleString("pt-BR");

  const cm = (v) => (v * 100).toFixed(0);

  function atualizar(dt) {
    const n = Math.ceil(dt / (1 / 180));
    tanque.atualizar(dt);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) veiculo.passo(dt / n);
    tempoFisica = tempoFisica * 0.95 + (performance.now() - t0) * 0.05;

    const emPe = CIMA.applyRotationQuaternion(nave.rotationQuaternion).y > 0.95;
    chegou = emPe && corpo.contatos.length >= 3 && corpo.vel.length() < 0.2 &&
      corpo.giro.length() < 0.3 && corpo.contatos.some((c) => /^finish/i.test(c.malha.name));

    const hit = colisao.lancar(nave.position, new Vector3(0, -1, 0), 1000);
    efeitos.atualizar(hit);
    const altura = hit ? Math.max(hit.distance - T / 2, 0) : null;

    hud.textContent = [
      ...avisos,
      fase.nome,
      `Altura: ${altura === null ? "--" : altura.toFixed(1)} m`,
      `Vel. vertical: ${corpo.vel.y.toFixed(1)} m/s`,
      `Vel. horizontal: ${Math.hypot(corpo.vel.x, corpo.vel.z).toFixed(1)} m/s`,
      `Centro de gravidade (cm do meio): X ${cm(corpo.cg.x)} | altura ${cm(corpo.cg.y)} | Z ${cm(corpo.cg.z)}`,
      `Gravidade ${cfg.gravidade} m/s² | ar ${cfg.densidade} kg/m³`,
      `Peso nave ${kg(cfg.foguete.pesoNave)} + peso gás ${kg(veiculo.combustivel)} = peso total ${kg(veiculo.pesoTotal())} kg`,
      `Combustível: ${((100 * veiculo.combustivel) / cfg.foguete.pesoCombustivel).toFixed(0)}%`,
      ...(veiculo.abastecendo
        ? [veiculo.combustivel >= cfg.foguete.pesoCombustivel
            ? "TANQUE CHEIO"
            : `ABASTECENDO (Gas${veiculo.abastecendo.nivel}): +${kg(veiculo.abastecendo.vazao)} kg/s`]
        : []),
      `Força/peso: ${veiculo.forcaSobrePeso().toFixed(2)}${veiculo.forcaSobrePeso() < 1 ? "  PESADO DEMAIS PARA DECOLAR" : ""}`,
      ...(chegou ? [proxima ? "CHEGOU!  N: próxima fase" : "CHEGOU!  M: menu"] : []),
      `FPS: ${engine.getFps().toFixed(0)} | desenhos: ${medidor.drawCallsCounter.current} | física: ${tempoFisica.toFixed(1)} ms`,
      multi.texto(),
      veiculo.ajuda(),
      "R: reiniciar | P: regulagens | M: menu",
    ].join("\n");
  }

  reiniciar();
  if (espectador) {
    veiculo.passo(0.001); // só para posicionar bocais e chamas que os outros pilotos copiam
    nave.setEnabled(false); // sem nave própria: quem vê a fase é a câmera parada
  }
  multi.configurar();
  engine.runRenderLoop(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    if (espectador) {
      const e = cfg.espectador;
      camera.olho.fov = (e.fov * Math.PI) / 180;
      camera.olho.position.set(e.x, e.y, e.z);
      camera.olho.setTarget(vista);
      multi.atualizar(dt);
      hud.textContent = [
        ...avisos,
        `${fase.nome} (modo espectador)`,
        multi.texto(),
        `FPS: ${engine.getFps().toFixed(0)}`,
        "P: posição da câmera (X, Y, Z, FOV) | M: menu",
      ].join("\n");
      scene.render();
      return;
    }
    atualizar(dt);
    multi.atualizar(dt);
    camera.mover();
    som(veiculo.som());
    scene.render();
  });
}
