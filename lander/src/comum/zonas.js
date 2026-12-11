// pontos de zoom definidos no nome do objeto: Gas1_z3, Caixa_z10_d15, Zona_z0.3_d20
// _z = zoom (como o "Zoom na base"); _d = distância em metros até voltar ao zoom de voo
export function lerNome(nome) {
  const valor = (letra) => {
    const achado = new RegExp(`_${letra}(\\d+(?:[.,]\\d{1,2})?)(?=$|[_.])`, "i").exec(nome);
    return achado ? Number(achado[1].replace(",", ".")) : null;
  };
  return { zoom: valor("z") || null, alcance: valor("d") };
}

export const ehZona = (nome) => /^zona/i.test(nome);

export function criarZonas(malhas) {
  const zonas = [];
  for (const m of malhas) {
    if (!m.getTotalVertices()) continue;
    const { zoom, alcance } = lerNome(m.name);
    // Start e Finish sem _z continuam usando o valor do painel
    if (!zoom && !/^(start|finish)/i.test(m.name)) continue;
    m.computeWorldMatrix(true);
    zonas.push({ caixa: m.getBoundingInfo().boundingBox, zoom, alcance, nome: m.name });
  }
  return zonas;
}
