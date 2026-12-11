// liga e desliga as imagens (texturas) dos materiais da fase; sem elas sobra a cor do material
const CAMPOS = ["albedoTexture", "diffuseTexture", "baseTexture"];

export function criarTexturas(malhas, cfg) {
  const materiais = new Set();
  const juntar = (mat) => {
    if (!mat) return;
    if (mat.subMaterials) mat.subMaterials.forEach(juntar);
    else materiais.add(mat);
  };
  for (const m of malhas) juntar((m.sourceMesh ?? m).material);

  // guarda as imagens originais de cada material
  const guardadas = new Map();
  for (const mat of materiais) {
    const imagens = {};
    for (const campo of CAMPOS) if (mat[campo]) imagens[campo] = mat[campo];
    if (Object.keys(imagens).length) guardadas.set(mat, imagens);
  }

  let ligadas = true;
  function aplicar() {
    const quer = cfg.ligar.texturas !== false;
    if (quer === ligadas) return;
    ligadas = quer;
    for (const [mat, imagens] of guardadas)
      for (const [campo, tex] of Object.entries(imagens)) mat[campo] = quer ? tex : null;
  }
  return { aplicar, quantas: () => guardadas.size };
}
