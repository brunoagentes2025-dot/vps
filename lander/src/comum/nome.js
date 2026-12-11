// nome do jogador no multijogador: guardado no navegador, até existir login
const CHAVE = "lander-nome";
const sorteio = () => `Piloto${Math.floor(1000 + Math.random() * 9000)}`;

export function lerNome() {
  try {
    let nome = localStorage.getItem(CHAVE);
    if (!nome) {
      nome = sorteio();
      localStorage.setItem(CHAVE, nome);
    }
    return nome;
  } catch {
    return sorteio();
  }
}

export function salvarNome(nome) {
  const limpo = String(nome).trim().slice(0, 16);
  if (!limpo) return;
  try { localStorage.setItem(CHAVE, limpo); } catch {}
}
