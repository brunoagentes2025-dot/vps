import { MeshBuilder, Mesh, VertexData, StandardMaterial, Color3, Vector3, Quaternion } from "@babylonjs/core";
import { amostras, nivel, cortar } from "./liquido.js";

// centro da estrutura: posição das peças "_p20", "_p99"... ponderada pelo número
export function centroDasPecas(malhas) {
  const pecas = new Map();
  for (const m of malhas) {
    const nome = m.name.replace(/_primitive\d+$/, "");
    const achado = /_p(\d+(?:[.,]\d{1,2})?)(?=$|[_.])/i.exec(nome);
    if (!achado || !m.getTotalVertices()) continue;
    m.computeWorldMatrix(true);
    const peca = pecas.get(nome) ?? { peso: Number(achado[1].replace(",", ".")), centros: [] };
    peca.centros.push(m.getBoundingInfo().boundingBox.centerWorld.clone());
    pecas.set(nome, peca);
  }
  const soma = new Vector3();
  let total = 0;
  for (const { peso, centros } of pecas.values()) {
    const centro = centros.reduce((s, c) => s.add(c), new Vector3()).scale(1 / centros.length);
    soma.addInPlace(centro.scale(peso));
    total += peso;
  }
  return total ? soma.scale(1 / total) : soma;
}

// o objeto "Gas_Nave" do veiculo.glb define onde fica o tanque e o tamanho dele
export function tanqueDoModelo(malhas) {
  const achadas = malhas.filter((m) => /^gas[ _]?nave/i.test(m.name) && m.getTotalVertices() > 0);
  if (!achadas.length) return null;
  let min = null, max = null;
  for (const m of achadas) {
    m.computeWorldMatrix(true);
    const caixa = m.getBoundingInfo().boundingBox;
    min = min ? Vector3.Minimize(min, caixa.minimumWorld) : caixa.minimumWorld.clone();
    max = max ? Vector3.Maximize(max, caixa.maximumWorld) : caixa.maximumWorld.clone();
    m.isVisible = false; // no jogo aparece o tanque com líquido no lugar
  }
  if (!min) return null;
  const meio = max.subtract(min).scale(0.5);
  return { centro: min.add(max).scale(0.5), meio: [meio.x, meio.y, meio.z] };
}

export function criarTanque({ scene, nave, cfg, corpo, veiculo, estrutura, modelo, carcaca }) {
  const T = cfg.tamanho;
  const meio = modelo?.meio ?? [0.22 * T, 0.46 * T, 0.22 * T];
  const lugar = modelo?.centro ?? Vector3.Zero();
  const pontos = amostras(meio);

  function peca(malha, cor, alfa) {
    const m = new StandardMaterial(malha.name + "Mat", scene);
    m.emissiveColor = cor;
    m.disableLighting = true;
    m.alpha = alfa;
    m.backFaceCulling = false;
    malha.material = m;
    malha.parent = nave;
    malha.isPickable = false;
    return malha;
  }
  const vidro = peca(MeshBuilder.CreateBox("tanque",
    { width: meio[0] * 2, height: meio[1] * 2, depth: meio[2] * 2 }, scene), new Color3(0.8, 0.9, 1), 0.15);
  const corpoLiquido = peca(new Mesh("liquido", scene), new Color3(0.1, 0.55, 0.75), 0.75);
  const superficie = peca(new Mesh("superficie", scene), new Color3(0.4, 0.9, 1), 0.9);
  const marca = peca(MeshBuilder.CreateSphere("centroGravidade", { diameter: 0.14 * T }, scene),
    new Color3(1, 0.1, 0.1), 1);
  marca.renderingGroupId = 1; // o ponto do centro de gravidade aparece sempre

  // referências: eixo do foguete de baixo (branco) e prumo do centro de gravidade (vermelho)
  function linha(nome, cor) {
    const l = MeshBuilder.CreateLines(nome, { points: [new Vector3(0, -T, 0), new Vector3(0, T, 0)] }, scene);
    l.color = cor;
    l.parent = nave;
    l.isPickable = false;
    l.renderingGroupId = 1;
    return l;
  }
  const eixoJato = linha("eixoJato", new Color3(1, 1, 1));
  const prumo = linha("prumo", new Color3(1, 0.1, 0.1));

  for (const m of [vidro, corpoLiquido, superficie]) m.position.copyFrom(lugar);

  function desenhar(malha, faces) {
    malha.setEnabled(faces.length > 0);
    if (!faces.length) return;
    const dados = new VertexData();
    dados.positions = [];
    dados.indices = [];
    for (const face of faces) {
      const base = dados.positions.length / 3;
      for (const p of face) dados.positions.push(...p);
      for (let i = 1; i < face.length - 1; i++) dados.indices.push(base, base + i, base + i + 1);
    }
    dados.applyToMesh(malha, true);
  }

  // "para cima" do líquido: segue a vertical com um balanço, como uma mola
  const cima = new Vector3(0, 1, 0);
  const balanco = new Vector3();
  let velAnterior = new Vector3();

  function atualizar(dt) {
    // aceleração da nave empurra o líquido para o lado contrário
    const acel = corpo.vel.subtract(velAnterior).scale(1 / Math.max(dt, 0.001));
    velAnterior = corpo.vel.clone();
    const alvo = new Vector3(acel.x * 0.12, 1, acel.z * 0.12).normalize();
    balanco.addInPlace(alvo.subtract(cima).scale(40 * dt));
    balanco.scaleInPlace(Math.max(1 - 3 * dt, 0));
    cima.addInPlace(balanco.scale(dt)).normalize();

    const local = cima.applyRotationQuaternion(Quaternion.Inverse(nave.rotationQuaternion));
    const n = [local.x, local.y, local.z];
    const cheio = Math.min(Math.max(veiculo.combustivel / cfg.foguete.pesoCombustivel, 0), 1);
    const { h, centro } = nivel(pontos, n, cheio);

    // centro de gravidade = estrutura + combustível, cada um com seu peso
    const nave_kg = cfg.foguete.pesoNave, gas_kg = veiculo.combustivel;
    const cg = estrutura.scale(nave_kg).add(new Vector3(...centro).add(lugar).scale(gas_kg))
      .scale(1 / Math.max(nave_kg + gas_kg, 1));
    corpo.definirCentro(cfg.ligar.centro ? cg : Vector3.Zero());

    // por padrão o tanque fica por dentro, escondido pelas peças da nave
    for (const m of [vidro, corpoLiquido, superficie]) m.renderingGroupId = cfg.ligar.raioX ? 1 : 0;
    for (const m of carcaca) m.visibility = 1 - cfg.transparenciaNave;
    const mostrar = cfg.ligar.tanque;
    vidro.setEnabled(mostrar);
    marca.setEnabled(mostrar);
    marca.position.copyFrom(cg);
    // a esfera foi criada com diâmetro 0,14*T
    marca.scaling.setAll(cfg.bolinha.tamanho / (0.14 * T));
    marca.material.emissiveColor = Color3.FromHexString(cfg.bolinha.cor);
    marca.material.alpha = cfg.bolinha.alpha;
    eixoJato.setEnabled(mostrar && cfg.ligar.riscos);
    prumo.setEnabled(mostrar && cfg.ligar.riscos);
    eixoJato.alpha = prumo.alpha = cfg.bolinha.alphaRisco;
    prumo.color = Color3.FromHexString(cfg.bolinha.cor);
    prumo.position.set(cg.x, 0, cg.z);
    const forma = mostrar && cheio > 0 ? cortar(meio, n, h) : { faces: [], superficie: null };
    desenhar(corpoLiquido, forma.faces);
    desenhar(superficie, forma.superficie ? [forma.superficie] : []);
  }

  return {
    atualizar,
    reiniciar() {
      cima.set(0, 1, 0);
      balanco.set(0, 0, 0);
      velAnterior = new Vector3();
    },
  };
}
