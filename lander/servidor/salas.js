// salas de jogo: uma por fase. Entrou, está na sala; chegou o segundo, já são dois.
const MAX_JOGADORES = 8;
const MAX_ESPECTADORES = 20;
const INTERVALO_MS = 50;     // 20 envios por segundo
const SILENCIO_MS = 20000;   // sem notícias por tanto tempo = desconectado

export function criarSalas({ aoLogar = console.log, silencioMs = SILENCIO_MS } = {}) {
  const salas = new Map(); // fase -> { jogadores: Map(id -> jogador), timer }
  let proximoId = 1;

  const decimais = (v, n) =>
    Array.isArray(v) && v.length === n && v.every((x) => typeof x === "number" && Number.isFinite(x))
      ? v.map((x) => Math.round(x * 1000) / 1000) : null;

  function transmitir() {
    const agora = Date.now();
    for (const [nome, sala] of salas) {
      const jogadores = [...sala.jogadores.values()];
      for (const j of jogadores) if (agora - j.visto > silencioMs) j.con.fechar();
      if (!jogadores.some((j) => j.sujo)) continue;
      for (const j of jogadores) {
        const outros = jogadores.filter((o) => o !== j && o.estado)
          .map((o) => ({ id: o.id, ...o.estado }));
        if (outros.length) j.enviar({ t: "mundo", n: outros });
      }
      for (const j of jogadores) j.sujo = false;
    }
  }

  function aceitar(con) {
    const jogador = {
      id: proximoId++, nome: "Piloto", sala: null, estado: null, sujo: false,
      visto: Date.now(), con,
      enviar: (obj) => con.enviar(JSON.stringify(obj)),
    };

    function entrar(m) {
      const fase = String(m.fase ?? "");
      if (!/^fase\d{1,3}$/.test(fase)) return con.fechar();
      const nome = String(m.nome ?? "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
      jogador.espectador = m.espectador === true; // vê a sala sem aparecer nela
      jogador.nome = nome || `Piloto ${jogador.id}`;
      let sala = salas.get(fase);
      if (!sala) {
        sala = { nome: fase, jogadores: new Map(), timer: null };
        salas.set(fase, sala);
      }
      const doSala = [...sala.jogadores.values()];
      const lotada = jogador.espectador
        ? doSala.filter((o) => o.espectador).length >= MAX_ESPECTADORES
        : doSala.filter((o) => !o.espectador).length >= MAX_JOGADORES;
      if (lotada) {
        jogador.enviar({ t: "cheia" });
        return con.fechar();
      }
      jogador.sala = sala;
      jogador.enviar({
        t: "bemvindo", id: jogador.id,
        jogadores: [...sala.jogadores.values()].filter((o) => !o.espectador).map((o) => ({ id: o.id, nome: o.nome })),
      });
      if (!jogador.espectador) for (const o of sala.jogadores.values()) o.enviar({ t: "entrou", id: jogador.id, nome: jogador.nome });
      sala.jogadores.set(jogador.id, jogador);
      if (!sala.timer) sala.timer = setInterval(transmitir, INTERVALO_MS);
      aoLogar(`[multijogador] ${jogador.nome}${jogador.espectador ? " (espectador)" : ""} entrou em ${fase} (${sala.jogadores.size} na sala)`);
    }

    function sair() {
      const sala = jogador.sala;
      if (!sala) return;
      jogador.sala = null;
      sala.jogadores.delete(jogador.id);
      if (!jogador.espectador) for (const o of sala.jogadores.values()) o.enviar({ t: "saiu", id: jogador.id });
      aoLogar(`[multijogador] ${jogador.nome} saiu de ${sala.nome} (${sala.jogadores.size} na sala)`);
      if (!sala.jogadores.size) {
        clearInterval(sala.timer);
        salas.delete(sala.nome);
      }
    }

    return {
      mensagem(texto) {
        if (texto.length > 2000) return con.fechar();
        let m;
        try { m = JSON.parse(texto); } catch { return; }
        if (!m || typeof m !== "object") return;
        jogador.visto = Date.now();
        if (m.t === "entrar" && !jogador.sala) return entrar(m);
        if (m.t === "estado" && jogador.sala && !jogador.espectador) {
          const p = decimais(m.p, 3), q = decimais(m.q, 4), v = decimais(m.v, 3);
          if (!p || !q || !v) return;
          const j = Number.isInteger(m.j) && m.j >= 0 && m.j < 1024 ? m.j : 0;
          const c = typeof m.c === "number" && Number.isFinite(m.c) ? Math.min(Math.max(m.c, 0), 1) : 1;
          jogador.estado = { p, q, v, j, c: Math.round(c * 1000) / 1000 };
          jogador.sujo = true;
        }
        // "ping" só serve para mostrar que a conexão está viva
      },
      fechou: sair,
    };
  }

  return { aceitar, salas };
}
