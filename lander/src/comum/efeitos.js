import { ParticleSystem, DynamicTexture, PointLight, GlowLayer, ShadowGenerator,
  MeshBuilder, StandardMaterial, Quaternion, Scene, Vector3, Color3, Color4 } from "@babylonjs/core";

const FORCA_REFERENCIA = 4; // nesta força a quantidade de partículas não muda

export function criarEfeitos({ scene, nave, cfg, sol, sombras, jatos }) {
  const T = cfg.tamanho;

  // bolinha macia usada por todas as partículas
  const textura = new DynamicTexture("particula", 64, scene, false);
  const ctx = textura.getContext();
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  textura.update();
  textura.hasAlpha = true;

  function sistema(nome, quantidade) {
    const p = new ParticleSystem(nome, quantidade, scene);
    p.particleTexture = textura;
    p.emitter = new Vector3();
    p.minEmitBox = new Vector3(-0.1, 0, -0.1).scale(T);
    p.maxEmitBox = new Vector3(0.1, 0, 0.1).scale(T);
    p.emitRate = 0;
    p.start();
    return p;
  }

  const criarFogo = (j, quantidade = 2000) => {
    const p = sistema("fogo", quantidade);
    p.color1 = new Color4(1, 0.8, 0.3, 1);
    p.color2 = new Color4(1, 0.35, 0.05, 1);
    p.colorDead = new Color4(0.2, 0.2, 0.2, 0);
    p.blendMode = ParticleSystem.BLENDMODE_ADD;
    p.minSize = 0.15 * T * j.tam;
    p.maxSize = 0.5 * T * j.tam;
    p.minLifeTime = 0.08;
    p.maxLifeTime = 0.3;
    p.minEmitPower = 4 * T;
    p.maxEmitPower = 8 * T;
    return p;
  };
  const fogos = jatos.map((j) => criarFogo(j));

  const criarPoeira = (quantidade = 600) => {
    const p = sistema("poeira", quantidade);
    p.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    p.minSize = 0.3 * T;
    p.maxSize = 1.2 * T;
    p.minLifeTime = 0.5;
    p.maxLifeTime = 1.5;
    p.minEmitPower = 1;
    p.maxEmitPower = 3;
    p.direction1 = new Vector3(-1.5, 0.1, -1.5);
    p.direction2 = new Vector3(1.5, 0.8, 1.5);
    return p;
  };
  const poeira = criarPoeira();

  // clarão do foguete: fica sempre ligado e só muda a força (evita engasgos)
  const luz = new PointLight("luzJato", new Vector3(), scene);
  luz.diffuse = new Color3(1, 0.55, 0.2);
  luz.range = 15 * T;
  luz.intensity = 0;

  const brilho = new GlowLayer("brilho", scene);
  for (const j of jatos) brilho.addIncludedOnlyMesh(j.chama);

  // sombra falsa: uma mancha com degradê radial no chão embaixo de cada nave
  const CIMA = new Vector3(0, 1, 0);
  const texBolha = new DynamicTexture("sombraFalsa", 128, scene, false);
  texBolha.hasAlpha = true;
  const matBolha = new StandardMaterial("sombraFalsaMat", scene);
  matBolha.diffuseTexture = texBolha;
  matBolha.useAlphaFromDiffuseTexture = true;
  matBolha.emissiveColor = new Color3(1, 1, 1);
  matBolha.disableLighting = true;
  matBolha.backFaceCulling = false;
  matBolha.zOffset = -2; // não pisca junto com o chão
  matBolha.fogEnabled = false;
  let chaveBolha = "";

  function pintarBolha() {
    const b = cfg.sombraFalsa;
    const chave = JSON.stringify(b);
    if (chave === chaveBolha) return;
    chaveBolha = chave;
    const c = Color3.FromHexString(b.cor);
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
    const ctx = texBolha.getContext();
    ctx.clearRect(0, 0, 128, 128);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},${b.centro})`);
    g.addColorStop(Math.min(b.suavidade, 0.99), `rgba(${rgb},${b.centro})`);
    g.addColorStop(1, `rgba(${rgb},${b.borda})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    texBolha.update();
  }

  function criarBolha() {
    const m = MeshBuilder.CreateGround("sombraFalsa", { width: 1, height: 1 }, scene);
    m.material = matBolha;
    m.isPickable = false;
    m.rotationQuaternion = Quaternion.Identity();
    m.alphaIndex = 10;
    m.setEnabled(false);
    return m;
  }

  // cada nave (a minha e as dos outros): malhas da sombra real, mancha, posição e se o foguete está aceso
  const naves = new Set();
  function novaNave({ corpos, bolha, posicao, aceso }) {
    const rec = { corpos, bolha, posicao, aceso, apagado: 0, projeta: null, t: performance.now() };
    naves.add(rec);
    aplicarSombraNaves();
    return rec;
  }
  function aplicarSombraNaves() {
    for (const rec of naves) {
      // com o foguete aceso por perto a sombra real também some
      const projeta = cfg.ligar.sombraNave && !(cfg.ligar.sombraApaga && rec.apagado > 0.5);
      if (projeta === rec.projeta) continue;
      rec.projeta = projeta;
      for (const m of rec.corpos) {
        if (projeta) sombras.addShadowCaster(m, false);
        else sombras.removeShadowCaster(m, false);
      }
    }
  }

  // o foguete aceso ilumina o chão: apaga a sombra da própria nave e das que estão no raio da sombra
  function atualizarApagado(rec, tamanho) {
    const b = cfg.sombraFalsa;
    const agora = performance.now();
    const dt = (agora - rec.t) / 1000;
    rec.t = agora;
    let alvo = 0;
    if (cfg.ligar.sombraApaga) {
      const raio = tamanho * b.apagaRaio;
      for (const o of naves)
        if (o.aceso() && Vector3.Distance(rec.posicao, o.posicao) < raio) { alvo = 1; break; }
    }
    rec.apagado += (alvo - rec.apagado) * (b.apagaTempo > 0 ? Math.min(dt / b.apagaTempo, 1) : 1);
    if (Math.abs(alvo - rec.apagado) < 0.001) rec.apagado = alvo;
  }

  // "chao" é o raio para baixo (com a normal do chão)
  function moverBolha(rec, chao) {
    const b = cfg.sombraFalsa;
    const m = rec.bolha;
    const altura = chao ? Math.max(chao.distance - T / 2, 0) : Infinity;
    const tamanho = b.tamanho * (1 + b.crescer * 3 * (Math.min(altura, b.distancia) / b.distancia));
    atualizarApagado(rec, tamanho);
    aplicarSombraNaves();
    const ativa = cfg.ligar.sombraFalsa && chao && altura < b.distancia;
    m.setEnabled(!!ativa);
    if (!ativa) return;
    m.scaling.set(tamanho, 1, tamanho);
    // some aos poucos com a altura, e some também com o foguete aceso por perto
    const t = Math.min(Math.max((altura - b.alturaInicio) / Math.max(b.distancia - b.alturaInicio, 0.1), 0), 1);
    m.visibility = (1 - Math.pow(t, b.curva)) * (1 - rec.apagado * (cfg.ligar.sombraApaga ? b.apagaForca : 0));
    const pos = rec.posicao;
    m.position.set(pos.x, pos.y - chao.distance, pos.z);
    m.position.addInPlace(chao.n.scale(0.03));
    Quaternion.FromUnitVectorsToRef(CIMA, chao.n, m.rotationQuaternion);
  }
  const bolhaLocal = criarBolha();
  const temFogo = (ligado) => (i) => (cfg.sombraFalsa.apagaJatos === "qualquer" ? true : i === 0) && ligado(i);
  const naveLocal = novaNave({ corpos: [], bolha: bolhaLocal, posicao: nave.position,
    aceso: () => jatos.some((j, i) => temFogo((k) => jatos[k].ligado)(i)) });
  // as malhas da minha nave (o jogo avisa quais são)
  function registrarCorpos(lista) {
    naveLocal.corpos = lista;
    naveLocal.projeta = null;
    aplicarSombraNaves();
  }

  const FILTROS = {
    dura: ShadowGenerator.FILTER_NONE,
    suave: ShadowGenerator.FILTER_PCF,
    realista: ShadowGenerator.FILTER_PCSS,
  };

  // regulagens do painel
  function aplicar() {
    sol.shadowEnabled = cfg.ligar.sombra;
    pintarBolha();
    aplicarSombraNaves();
    const s = cfg.sombra;
    if (sombras.mapSize !== s.resolucao) sombras.mapSize = s.resolucao;
    sombras.filter = FILTROS[s.tipo];
    sombras.filteringQuality = ShadowGenerator.QUALITY_HIGH;
    sombras.contactHardeningLightSizeUVRatio = s.borrado;
    sombras.darkness = 1 - s.intensidade;
    sombras.shadowMaxZ = s.distancia;

    const img = scene.imageProcessingConfiguration;
    img.contrast = cfg.ligar.imagem ? cfg.imagem.contraste : 1;
    img.exposure = cfg.ligar.imagem ? cfg.imagem.exposicao : 1;
    img.vignetteEnabled = cfg.ligar.imagem && cfg.imagem.vinheta > 0;
    img.vignetteWeight = cfg.imagem.vinheta;

    scene.fogMode = cfg.ligar.nevoa && cfg.nevoa.densidade > 0 ? Scene.FOGMODE_EXP2 : Scene.FOGMODE_NONE;
    scene.fogDensity = cfg.nevoa.densidade;
    scene.fogColor = Color3.FromHexString(cfg.nevoa.cor);

    brilho.intensity = cfg.efeitos.brilho;

    for (const p of [poeira, ...remotos].map((r) => r.poeira ?? r)) corPoeira(p);
  }

  function corPoeira(p) {
    const c = Color3.FromHexString(cfg.efeitos.corPoeira);
    p.color1 = new Color4(c.r, c.g, c.b, 0.5);
    p.color2 = new Color4(c.r * 0.8, c.g * 0.8, c.b * 0.8, 0.35);
    p.colorDead = new Color4(c.r, c.g, c.b, 0);
  }

  // fogo e poeira de uma nave (a minha ou a de outro piloto); "ligado(i)" diz se o jato i está aceso
  function emitir({ fogos, poeira, posicao, giro, ligado, chao }) {
    let forca = 0;
    jatos.forEach((j, i) => {
      const p = fogos[i];
      const aceso = ligado(i);
      // sensibilidade 0 = ignora a força; 1 = proporcional; 2 = diferença exagerada
      const forca_jato = j.baixo ? cfg.foguete.empuxo : cfg.foguete.lateral;
      const sens = j.baixo ? cfg.efeitos.sensBaixo : cfg.efeitos.sensLateral;
      const proporcao = forca_jato > 0 ? Math.pow(forca_jato / FORCA_REFERENCIA, sens) : 0;
      p.emitRate = aceso && cfg.ligar.fogo
        ? Math.min(500 * j.tam * cfg.efeitos.fogo * proporcao, 8000) : 0;
      if (!aceso) return;
      forca = Math.max(forca, j.tam);
      const empurra = j.empurrao.applyRotationQuaternion(giro);
      const bocal = j.bocal.applyRotationQuaternion(giro);
      p.emitter.copyFrom(posicao.add(bocal).subtract(empurra.scale(T * 0.05)));
      p.direction1 = empurra.scale(-1).add(new Vector3(-0.2, -0.2, -0.2));
      p.direction2 = empurra.scale(-1).add(new Vector3(0.2, 0.2, 0.2));
    });

    // poeira: só com o foguete de baixo perto do chão
    const alcance = cfg.efeitos.alturaPoeira;
    const perto = cfg.ligar.poeira && ligado(0) && chao && chao.distance < alcance;
    poeira.emitRate = perto ? 400 * cfg.efeitos.poeira * (1 - chao.distance / alcance) : 0;
    if (perto) {
      poeira.emitter.copyFrom(posicao);
      poeira.emitter.y -= chao.distance - 0.1;
      poeira.gravity = new Vector3(0, -cfg.gravidade * 0.5, 0);
    }
    return forca;
  }

  // a cada quadro; "chao" é o resultado do raio para baixo
  function atualizar(chao) {
    const forca = emitir({ fogos, poeira, posicao: nave.position, giro: nave.rotationQuaternion,
      ligado: (i) => jatos[i].ligado, chao });

    naveLocal.posicao = nave.position;
    moverBolha(naveLocal, chao);
    luz.position.copyFrom(nave.position);
    luz.position.y -= T;
    luz.intensity = forca * cfg.efeitos.luz * (0.85 + Math.random() * 0.3);
  }

  // efeitos de outro piloto: fogo, poeira, brilho e sombra, como na minha nave
  const remotos = new Set();
  function novoRemoto({ chamas = [], corpos = [] }) {
    const r = { fogos: jatos.map((j) => criarFogo(j, 600)), poeira: criarPoeira(300), bolha: criarBolha() };
    corPoeira(r.poeira);
    for (const c of chamas) brilho.addIncludedOnlyMesh(c);
    for (const m of corpos) m.receiveShadows = true;
    r.nave = novaNave({ corpos, bolha: r.bolha, posicao: new Vector3(), aceso: () => false });
    remotos.add(r);
    return {
      // "bits": jatos acesos (um bit por jato); "chao": raio para baixo a partir da nave
      atualizar(posicao, giro, bits, chao) {
        emitir({ fogos: r.fogos, poeira: r.poeira, posicao, giro, ligado: (i) => !!((bits >> i) & 1), chao });
        r.nave.posicao = posicao;
        r.nave.aceso = () => jatos.some((j, i) => temFogo((k) => !!((bits >> k) & 1))(i));
        moverBolha(r.nave, chao);
      },
      dispose() {
        remotos.delete(r);
        r.fogos.forEach((p) => p.dispose());
        r.poeira.dispose();
        for (const c of chamas) brilho.removeIncludedOnlyMesh(c);
        for (const m of corpos) sombras.removeShadowCaster(m, false);
        naves.delete(r.nave);
        r.bolha.dispose();
      },
    };
  }

  aplicar();
  return { aplicar, atualizar, novoRemoto, registrarCorpos };
}
