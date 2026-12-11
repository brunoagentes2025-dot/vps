// lê os cones Jato_Principal, Jato_Left e Jato_Right (sem depender do Babylon)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// autovalores e autovetores de uma matriz simétrica 3x3 (método de Jacobi)
function autovetores(m) {
  const a = m.map((l) => [...l]);
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let volta = 0; volta < 30; volta++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const t = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
      const c = Math.cos(t), s = Math.sin(t);
      for (const M of [a, v]) for (let k = 0; k < 3; k++) {
        const x = M[k][p], y = M[k][q];
        M[k][p] = c * x - s * y;
        M[k][q] = s * x + c * y;
      }
      for (let k = 0; k < 3; k++) {
        const x = a[p][k], y = a[q][k];
        a[p][k] = c * x - s * y;
        a[q][k] = s * x + c * y;
      }
    }
  }
  return [0, 1, 2].map((i) => ({ valor: a[i][i], vetor: [v[0][i], v[1][i], v[2][i]] }));
}

// vertices = [[x,y,z], ...]; devolve a saída (ponta de raio menor) e a direção do fogo
export function lerCone(vertices) {
  const unicos = [...new Map(vertices.map((p) => [p.map((c) => c.toFixed(4)).join(), p])).values()];
  const centro = [0, 1, 2].map((e) => unicos.reduce((s, p) => s + p[e], 0) / unicos.length);
  const rel = unicos.map((p) => p.map((c, e) => c - centro[e]));
  const cov = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rel.reduce((s, p) => s + p[i] * p[j], 0)));
  // o cone é simétrico: o eixo é a direção diferente das outras duas
  const [a, b, c] = autovetores(cov).sort((x, y) => x.valor - y.valor);
  let eixo = (b.valor - a.valor < c.valor - b.valor ? c : a).vetor;

  const alturas = rel.map((p) => dot(p, eixo));
  const min = Math.min(...alturas), max = Math.max(...alturas);
  const raioEm = (h) => Math.max(...rel
    .filter((p, i) => Math.abs(alturas[i] - h) < (max - min) * 0.05)
    .map((p) => Math.hypot(...p.map((x, e) => x - eixo[e] * dot(p, eixo)))));
  let ponta = max;
  if (raioEm(min) < raioEm(max)) ponta = min;
  const saida = centro.map((x, e) => x + eixo[e] * ponta);
  const base = centro.map((x, e) => x + eixo[e] * (ponta === max ? min : max));
  if (ponta === min) eixo = eixo.map((x) => -x);
  return { saida, base, fogo: eixo };
}

const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SOBE = [0, 1, 0];
const horizontal = (v) => {
  const h = Math.hypot(v[0], v[2]);
  return h > 1e-6 ? [v[0] / h, 0, v[2] / h] : null;
};

// frente da nave e eixo do movimento 2.5D, deduzidos de onde estão os cones
// (meio do Jato_Front menos o do Jato_Rear = para onde a nave aponta; vale o mesmo para Left e Right)
export function orientar(bocais) {
  // o meio do cone: não depende de qual ponta solta o fogo
  const ponto = (c) => (c ? c.saida.map((x, i) => (x + c.base[i]) / 2) : [0, 0, 0]);
  const dif = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const temFR = !!(bocais.front || bocais.rear);
  const temLR = !!(bocais.left || bocais.right);
  let frente = temFR ? horizontal(dif(ponto(bocais.front), ponto(bocais.rear))) : null;
  let direita = temLR ? horizontal(dif(ponto(bocais.right), ponto(bocais.left))) : null;
  if (!frente && direita) frente = cruz(SOBE, direita);
  if (!direita && frente) direita = cruz(frente, SOBE);
  frente ??= [0, 0, 1];
  direita ??= [-1, 0, 0];
  // no 2.5D a nave é vista de lado: com Left/Right, eles vão para a esquerda e direita da tela
  return { frente, direita, eixo2d: temLR ? direita : frente };
}

// tecla e direção do empurrão (horizontal, no referencial do modelo) de um cone lateral
// pelaBoca: o fogo sai pela boca grande (o empurrão segue de lá para a ponta pequena)
export function teclaDoCone(cone, nome, orient, pelaBoca = true) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const neg = (a) => a.map((x) => -x);
  const empurrao = pelaBoca ? cone.fogo : neg(cone.fogo);
  let dir = horizontal(empurrao);
  if (!dir || Math.hypot(cone.fogo[0], cone.fogo[2]) < 0.2) {
    dir = { rear: orient.frente, front: neg(orient.frente), left: orient.direita, right: neg(orient.direita) }[nome];
  }
  const pf = dot(dir, orient.frente), pr = dot(dir, orient.direita);
  const tecla = Math.abs(pf) >= Math.abs(pr) ? (pf > 0 ? "Space" : "KeyS") : pr > 0 ? "KeyD" : "KeyA";
  return { tecla, dir };
}
