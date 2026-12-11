import { FreeCamera, Vector3 } from "@babylonjs/core";

export function criarCamera({ scene, engine, canvas, nave, cfg, bases, espectador = false }) {
  const olho = new FreeCamera("camera", new Vector3(0, 12, 45), scene);
  olho.maxZ = 5000;
  let mira = 0.38;
  let dist = null;

  const camera = {
    olho,
    rumo: 0,
    frente: () => new Vector3(Math.sin(camera.rumo), 0, Math.cos(camera.rumo)),
    direita: () => new Vector3(-Math.cos(camera.rumo), 0, Math.sin(camera.rumo)),
    // gira como o mouse; o dedo no celular usa o mesmo caminho
    girar(dx, dy, sensibilidade) {
      camera.rumo -= dx * sensibilidade;
      mira = Math.min(Math.max(mira + dy * sensibilidade, -0.2), 1.56); // quase 90°: vista de cima
    },
    reiniciar(rumo) {
      camera.rumo = rumo;
      mira = 0.38;
      dist = null;
      camera.mover();
    },
    mover() {
      const c = cfg.camera;
      const longe = bases.length ? c.distancia * c.zoomLonge : c.distancia;
      // vale o ponto de zoom mais próximo entre os que alcançam a nave
      let escolhido = null;
      for (const z of bases) {
        const d = Vector3.Distance(nave.position,
          Vector3.Clamp(nave.position, z.caixa.minimumWorld, z.caixa.maximumWorld));
        const alcance = z.alcance ?? c.baseLonge;
        if (d >= alcance) continue;
        const tamanho = z.caixa.extendSizeWorld.lengthSquared(); // empate: o menor objeto
        if (!escolhido || d < escolhido.d || (d === escolhido.d && tamanho < escolhido.tamanho))
          escolhido = { d, alcance, tamanho, zoom: z.zoom ?? c.zoomBase };
      }
      let ideal = longe;
      if (escolhido) {
        const { d, alcance, zoom } = escolhido;
        let t = (d - c.basePerto) / Math.max(alcance - c.basePerto, 0.1);
        t = Math.min(Math.max(t, 0), 1);
        t = t * t * (3 - 2 * t);
        const perto = c.distancia / zoom;
        ideal = perto + (longe - perto) * t;
      }
      if (dist === null) dist = ideal;
      // em "tempoZoom" segundos a troca completa cerca de 95% (0 = imediata)
      const parte = c.tempoZoom > 0 ? 1 - Math.exp((-3 * engine.getDeltaTime()) / (1000 * c.tempoZoom)) : 1;
      dist += (ideal - dist) * parte;
      const atras = camera.frente().scale(-Math.cos(mira)).add(new Vector3(0, Math.sin(mira), 0));
      olho.position = nave.position.add(atras.scale(dist));
      olho.setTarget(nave.position);
    },
  };

  if (espectador) return camera; // câmera parada: sem mouse travado
  canvas.addEventListener("click", () => canvas.requestPointerLock());
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== canvas) return;
    camera.girar(e.movementX, e.movementY, cfg.camera.sensibilidade);
  });
  return camera;
}
