import { Mesh } from "@babylonjs/core";

export function agrupar(cenario) {
  // junta os objetos de mesmo material para desenhar de uma vez só
  // (os originais ficam invisíveis e continuam servindo para a colisão)
  const grupos = new Map();
  for (const m of cenario) {
    if (!(m instanceof Mesh) || !m.getTotalVertices() || m.instances.length || m.skeleton) continue;
    const chave = `${m.material?.uniqueId}|${m.getVerticesDataKinds().sort()}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(m);
  }
  const desenho = new Set(cenario);
  for (const lista of grupos.values()) {
    if (lista.length < 2) continue;
    try {
      const junto = Mesh.MergeMeshes(lista, false, true);
      if (!junto) continue;
      junto.isPickable = false;
      junto.freezeWorldMatrix();
      desenho.add(junto);
      for (const m of lista) { m.isVisible = false; desenho.delete(m); }
    } catch (erro) {
      console.warn("não foi possível juntar", erro);
    }
  }
  console.log(`objetos no cenário: ${cenario.size} -> desenhados: ${desenho.size}`);
  return desenho;
}
