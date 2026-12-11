// WebSocket mínimo (RFC 6455), sem dependências: só mensagens de texto pequenas
import { createHash } from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_MENSAGEM = 64 * 1024;

function quadro(opcode, dados) {
  const n = dados.length;
  const cabeca = n < 126 ? Buffer.from([0x80 | opcode, n])
    : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255])
    : Buffer.concat([Buffer.from([0x80 | opcode, 127]), Buffer.alloc(8)]);
  if (n >= 65536) cabeca.writeBigUInt64BE(BigInt(n), 2);
  return Buffer.concat([cabeca, dados]);
}

// Liga o WebSocket no servidor HTTP, no caminho dado. aoConectar recebe { enviar, fechar }
// e devolve { mensagem(texto), fechou() }.
export function aceitarWebSocket(httpServer, caminho, aoConectar) {
  httpServer.on("upgrade", (req, socket) => {
    if (new URL(req.url, "http://x").pathname !== caminho) return; // deixa o Vite cuidar dos outros
    const chave = req.headers["sec-websocket-key"];
    if (req.headers.upgrade?.toLowerCase() !== "websocket" || !chave) return socket.destroy();

    // só aceita páginas servidas por este mesmo endereço (evita que outro site entre na sala)
    const origem = req.headers.origin;
    if (origem) {
      let mesmo = false;
      try { mesmo = new URL(origem).host === req.headers.host; } catch {}
      if (!mesmo) {
        socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        return;
      }
    }

    const aceite = createHash("sha1").update(chave + GUID).digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${aceite}\r\n\r\n`);
    socket.setNoDelay(true);

    let aberto = true;
    const encerrar = (codigo = 1000) => {
      if (!aberto) return;
      aberto = false;
      const corpo = Buffer.alloc(2);
      corpo.writeUInt16BE(codigo);
      socket.end(quadro(0x8, corpo));
      setTimeout(() => socket.destroy(), 1500).unref(); // se o outro lado não responder, derruba
    };
    const con = {
      enviar(texto) {
        if (aberto && !socket.destroyed && socket.writableLength < 1_000_000) {
          socket.write(quadro(0x1, Buffer.from(texto)));
        }
      },
      fechar: () => encerrar(1000),
    };
    const dono = aoConectar(con);

    let sobra = Buffer.alloc(0);
    let partes = []; // mensagem fragmentada em andamento
    let tamanhoPartes = 0;

    socket.on("data", (pedaco) => {
      sobra = sobra.length ? Buffer.concat([sobra, pedaco]) : pedaco;
      for (;;) {
        if (sobra.length < 2) return;
        const fim = !!(sobra[0] & 0x80);
        const opcode = sobra[0] & 0x0f;
        const mascarado = !!(sobra[1] & 0x80);
        let tamanho = sobra[1] & 0x7f;
        let pos = 2;
        if (tamanho === 126) {
          if (sobra.length < 4) return;
          tamanho = sobra.readUInt16BE(2);
          pos = 4;
        } else if (tamanho === 127) {
          if (sobra.length < 10) return;
          const grande = sobra.readBigUInt64BE(2);
          if (grande > BigInt(MAX_MENSAGEM)) return encerrar(1009);
          tamanho = Number(grande);
          pos = 10;
        }
        if (!mascarado) return encerrar(1002); // o navegador sempre mascara
        if (tamanho > MAX_MENSAGEM) return encerrar(1009);
        if (sobra.length < pos + 4 + tamanho) return; // falta chegar o resto
        const mascara = sobra.subarray(pos, pos + 4);
        const dados = Buffer.from(sobra.subarray(pos + 4, pos + 4 + tamanho));
        for (let i = 0; i < dados.length; i++) dados[i] ^= mascara[i & 3];
        sobra = sobra.subarray(pos + 4 + tamanho);

        if (opcode === 0x8) return encerrar(1000);
        if (opcode === 0x9) { if (aberto) socket.write(quadro(0xa, dados)); continue; }
        if (opcode === 0xa) continue;
        if (opcode === 0x1 || opcode === 0x0) {
          if (opcode === 0x1) { partes = []; tamanhoPartes = 0; }
          partes.push(dados);
          tamanhoPartes += dados.length;
          if (tamanhoPartes > MAX_MENSAGEM) return encerrar(1009);
          if (fim) {
            const texto = Buffer.concat(partes).toString("utf8");
            partes = [];
            tamanhoPartes = 0;
            dono.mensagem(texto);
          }
        }
        // opcode 0x2 (binário) e outros: ignorados
      }
    });
    socket.on("error", () => {});
    socket.on("close", () => { aberto = false; dono.fechou(); });
  });
}
