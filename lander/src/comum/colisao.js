import { Vector3 } from "@babylonjs/core";

export function criarColisao(cenario) {
  // grade de colisão: cada célula guarda só os triângulos que passam por ela
  const CELULA = 2;
  const grade = new Map();
  const gigantes = [];
  const chaveCelula = (i, k) => i * 100003 + k;

  function guardar(t) {
    const [a, b, c] = [t.a, t.b, t.c];
    const i0 = Math.floor(Math.min(a.x, b.x, c.x) / CELULA), i1 = Math.floor(Math.max(a.x, b.x, c.x) / CELULA);
    const k0 = Math.floor(Math.min(a.z, b.z, c.z) / CELULA), k1 = Math.floor(Math.max(a.z, b.z, c.z) / CELULA);
    if ((i1 - i0 + 1) * (k1 - k0 + 1) > 400) return gigantes.push(t);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const chave = chaveCelula(i, k);
      if (!grade.has(chave)) grade.set(chave, []);
      grade.get(chave).push(t);
    }
  }

  for (const malha of cenario) {
    if (!malha.getTotalVertices()) continue;
    const pos = malha.getVerticesData("position");
    const ind = malha.getIndices();
    const mundo = malha.computeWorldMatrix(true);
    const v = (n) => Vector3.TransformCoordinates(new Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]), mundo);
    for (let n = 0; n < ind.length; n += 3) {
      const a = v(ind[n]), b = v(ind[n + 1]), c = v(ind[n + 2]);
      guardar({ a, b, c, e1: b.subtract(a), e2: c.subtract(a), malha });
    }
  }

  // primeiro triângulo atingido pelo raio (dir deve ter tamanho 1)
  function lancar(o, d, alcance, somente) {
    let perto = alcance, alvo = null;
    const testar = (lista) => {
      for (const t of lista) {
        const { a, e1, e2 } = t;
        const px = d.y * e2.z - d.z * e2.y, py = d.z * e2.x - d.x * e2.z, pz = d.x * e2.y - d.y * e2.x;
        const det = e1.x * px + e1.y * py + e1.z * pz;
        if (det > -1e-9 && det < 1e-9) continue;
        const sx = o.x - a.x, sy = o.y - a.y, sz = o.z - a.z;
        const u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1.z - sz * e1.y, qy = sz * e1.x - sx * e1.z, qz = sx * e1.y - sy * e1.x;
        const w = (d.x * qx + d.y * qy + d.z * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const dist = (e2.x * qx + e2.y * qy + e2.z * qz) / det;
        if (dist >= 0 && dist <= perto) { perto = dist; alvo = t; }
      }
    };
    if (somente) testar(somente);
    else {
    const fx = o.x + d.x * alcance, fz = o.z + d.z * alcance;
    for (let i = Math.floor(Math.min(o.x, fx) / CELULA); i <= Math.floor(Math.max(o.x, fx) / CELULA); i++)
      for (let k = Math.floor(Math.min(o.z, fz) / CELULA); k <= Math.floor(Math.max(o.z, fz) / CELULA); k++) {
        const lista = grade.get(chaveCelula(i, k));
        if (lista) testar(lista);
      }
    testar(gigantes);
    }
    if (!alvo) return null;
    const n = Vector3.Cross(alvo.e1, alvo.e2).normalize();
    if (Vector3.Dot(n, d) > 0) n.scaleInPlace(-1);
    return { distance: perto, n, malha: alvo.malha };
  }

  // triângulos que encostam na caixa em volta da nave
  function vizinhos(p, r) {
    const achados = new Set();
    const testar = (lista) => {
      for (const t of lista) {
        const { a, b, c } = t;
        if (Math.min(a.x, b.x, c.x) > p.x + r || Math.max(a.x, b.x, c.x) < p.x - r) continue;
        if (Math.min(a.y, b.y, c.y) > p.y + r || Math.max(a.y, b.y, c.y) < p.y - r) continue;
        if (Math.min(a.z, b.z, c.z) > p.z + r || Math.max(a.z, b.z, c.z) < p.z - r) continue;
        achados.add(t);
      }
    };
    for (let i = Math.floor((p.x - r) / CELULA); i <= Math.floor((p.x + r) / CELULA); i++)
      for (let k = Math.floor((p.z - r) / CELULA); k <= Math.floor((p.z + r) / CELULA); k++) {
        const lista = grade.get(chaveCelula(i, k));
        if (lista) testar(lista);
      }
    testar(gigantes);
    return [...achados];
  }
  return { lancar, vizinhos };
}
