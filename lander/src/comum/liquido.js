// geometria do líquido num tanque em forma de caixa (sem depender do Babylon)
// meio = [meiaLargura, meiaAltura, meiaProfundidade]; n = "para cima" do líquido
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function amostras(meio, qx = 8, qy = 20, qz = 8) {
  const lista = [];
  for (let i = 0; i < qx; i++) for (let j = 0; j < qy; j++) for (let k = 0; k < qz; k++)
    lista.push([((i + 0.5) / qx * 2 - 1) * meio[0], ((j + 0.5) / qy * 2 - 1) * meio[1],
      ((k + 0.5) / qz * 2 - 1) * meio[2]]);
  return lista;
}

// altura da superfície que deixa a fração "cheio" do volume abaixo dela, e o centro do líquido
export function nivel(pontos, n, cheio) {
  const ordem = pontos.map((p) => [dot(p, n), p]).sort((a, b) => a[0] - b[0]);
  const q = Math.round(cheio * ordem.length);
  const centro = [0, 0, 0];
  for (let i = 0; i < q; i++) for (let e = 0; e < 3; e++) centro[e] += ordem[i][1][e] / q;
  let h;
  if (q <= 0) h = ordem[0][0] - 1;
  else if (q >= ordem.length) h = ordem[ordem.length - 1][0] + 1;
  else h = (ordem[q - 1][0] + ordem[q][0]) / 2;
  return { h, centro };
}

// faces da caixa cortada pelo plano dot(p, n) <= h; a última é a superfície
export function cortar(meio, n, h) {
  const [x, y, z] = meio;
  const v = (a, b, c) => [a * x, b * y, c * z];
  const caixa = [
    [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)],
    [v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)],
    [v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), v(1, -1, -1)],
    [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)],
    [v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)],
    [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)],
  ];
  const faces = [], corte = [];
  for (const face of caixa) {
    const nova = [];
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length];
      const da = dot(a, n) - h, db = dot(b, n) - h;
      if (da <= 0) nova.push(a);
      if ((da <= 0) !== (db <= 0)) {
        const p = a.map((c, e) => c + (b[e] - c) * (da / (da - db)));
        nova.push(p);
        corte.push(p);
      }
    });
    if (nova.length >= 3) faces.push(nova);
  }
  let superficie = null;
  if (corte.length >= 3) {
    const meioCorte = [0, 1, 2].map((e) => corte.reduce((s, p) => s + p[e], 0) / corte.length);
    const sub = (a, b) => a.map((c, e) => c - b[e]);
    const u = sub(corte[0], meioCorte);
    const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const angulo = (p) => { const d = sub(p, meioCorte); return Math.atan2(dot(d, w), dot(d, u)); };
    superficie = corte.sort((a, b) => angulo(a) - angulo(b));
  }
  return { faces, superficie };
}
