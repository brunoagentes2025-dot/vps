// corpo rígido em forma de cubo: usado por qualquer veículo
import { Vector3, Quaternion } from "@babylonjs/core";

const PONTOS = 4; // pontos de colisão por aresta

export function criarCorpo(nave, cfg, colisao) {
  const T = cfg.tamanho;
  const INERCIA = (T * T) / 6;
  const corpo = { vel: new Vector3(), giro: new Vector3(), contatos: [] };
  const antes = new Vector3();
  const cg = new Vector3(); // centro de gravidade, no referencial da nave
  corpo.cg = cg;
  corpo.definirCentro = (novo) => cg.copyFrom(novo);
  const centroNoMundo = () => cg.applyRotationQuaternion(nave.rotationQuaternion);

  const pontos = [];
  const passos = [...Array(PONTOS).keys()].map((i) => (i / (PONTOS - 1) - 0.5) * T);
  for (const x of passos) for (const y of passos) for (const z of passos)
    if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > T / 2 - 0.001)
      pontos.push(new Vector3(x, y, z));

  function contatos() {
    const lista = [];
    const perto = colisao.vizinhos(nave.position, T * 0.9);
    if (!perto.length) return lista;
    const centro = centroNoMundo();
    for (const ponto of pontos) {
      const r = ponto.applyRotationQuaternion(nave.rotationQuaternion);
      const alcance = r.length();
      const dir = r.scale(1 / alcance);
      const hit = colisao.lancar(nave.position, dir, alcance, perto);
      if (!hit) continue;
      const fundo = (alcance - hit.distance) * Math.abs(Vector3.Dot(hit.n, dir));
      lista.push({ r: r.subtract(centro), n: hit.n, fundo, malha: hit.malha });
    }
    return lista;
  }

  function impulso(r, d, j) {
    corpo.vel.addInPlace(d.scale(j));
    corpo.giro.addInPlace(Vector3.Cross(r, d).scale(j / INERCIA));
  }
  const velPonto = (r) => corpo.vel.add(Vector3.Cross(corpo.giro, r));
  const massaEfetiva = (r, d) => 1 / (1 + Vector3.Cross(r, d).lengthSquared() / INERCIA);

  // impulsos acumulados: com muitos pontos de contato o resultado fica equilibrado
  function resolver(lista) {
    for (const c of lista) {
      const vn = Vector3.Dot(velPonto(c.r), c.n);
      c.alvo = vn < -1 ? -cfg.fisica.quique * vn : 0; // velocidade de saída (quique)
      c.jn = 0;
      c.jt = new Vector3();
    }
    for (let volta = 0; volta < 12; volta++) {
      for (const c of lista) {
        const { r, n } = c;
        const vn = Vector3.Dot(velPonto(r), n);
        const novo = Math.max(c.jn + (c.alvo - vn) * massaEfetiva(r, n), 0);
        impulso(r, n, novo - c.jn);
        c.jn = novo;

        const v = velPonto(r);
        const t = v.subtract(n.scale(Vector3.Dot(v, n)));
        const rapidez = t.length();
        if (rapidez < 0.0001) continue;
        const atrito = c.jt.subtract(t.scale(massaEfetiva(r, t.scale(1 / rapidez))));
        const limite = cfg.fisica.atrito * c.jn;
        if (atrito.length() > limite) atrito.scaleInPlace(limite / (atrito.length() || 1));
        const delta = atrito.subtract(c.jt);
        const forca = delta.length();
        if (forca > 0) impulso(r, delta.scale(1 / forca), forca);
        c.jt = atrito;
      }
    }
    for (const { n, fundo } of lista) {
      const falta = fundo - Vector3.Dot(nave.position.subtract(antes), n);
      if (falta > 0.005) nave.position.addInPlace(n.scale((falta - 0.005) * 0.8));
    }
  }

  // move o corpo; "prender" mantém no plano 2.5D
  corpo.mover = (acel, dt, prender) => {
    corpo.vel.addInPlace(acel.scale(dt));
    nave.position.addInPlace(corpo.vel.scale(dt));
    const angulo = corpo.giro.length() * dt;
    if (angulo > 0.00001) {
      const antigo = centroNoMundo();
      const q = Quaternion.RotationAxis(corpo.giro.normalizeToNew(), angulo);
      nave.rotationQuaternion = q.multiply(nave.rotationQuaternion).normalize();
      nave.position.addInPlace(antigo.subtract(centroNoMundo()));
    }
    prender();
    antes.copyFrom(nave.position);
    corpo.contatos = contatos();
    if (corpo.contatos.length) {
      resolver(corpo.contatos);
      corpo.giro.scaleInPlace(1 - 0.5 * dt);
      prender();
    }
  };
  return corpo;
}
