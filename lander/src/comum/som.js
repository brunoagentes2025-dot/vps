// som dos jatos: ruído filtrado, gerado no próprio navegador
export function criarSom(cfg) {
  let audio, somBaixo, somLateral;
  function iniciarSom() {
    if (audio) return audio.resume();
    audio = new AudioContext();
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    const ruido = audio.createBufferSource();
    ruido.buffer = buffer;
    ruido.loop = true;
    const canal = (tipo, frequencia) => {
      const filtro = audio.createBiquadFilter();
      filtro.type = tipo;
      filtro.frequency.value = frequencia;
      const ganho = audio.createGain();
      ganho.gain.value = 0;
      ruido.connect(filtro).connect(ganho).connect(audio.destination);
      return ganho;
    };
    somBaixo = canal("lowpass", 400);    // ronco grave
    somLateral = canal("bandpass", 2500); // chiado
    ruido.start();
  }

  // o navegador só libera som depois de um clique ou tecla
  addEventListener("pointerdown", iniciarSom);
  addEventListener("keydown", iniciarSom);
  document.addEventListener("visibilitychange", () => {
    if (audio) document.hidden ? audio.suspend() : audio.resume();
  });

  return function atualizar({ baixo, lateral }) {
    if (!audio) return;
    somBaixo.gain.setTargetAtTime(baixo ? cfg.volume : 0, audio.currentTime, 0.05);
    somLateral.gain.setTargetAtTime(lateral ? cfg.volume * 0.35 : 0, audio.currentTime, 0.04);
  };
}
