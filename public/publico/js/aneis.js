// Curvas de nível com a forma do símbolo, usadas nas telas de erro.
const raiz = document.documentElement;
const quieto = () => 'parado' in raiz.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ligarAneis(canvas) {
  const ctx = canvas.getContext('2d');
  const cor = getComputedStyle(raiz).getPropertyValue('--marca').trim();
  let w = 0, h = 0;
  const medir = () => {
    const d = Math.min(2, devicePixelRatio || 1), r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    canvas.width = w * d; canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  const desenhar = (ms) => {
    const t = quieto() ? 0 : ms / 1000, R = Math.max(w, h) * 0.62;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = cor; ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const r = R * (1 - i * 0.145), fase = Math.PI + (i % 2 ? -1 : 1) * t * 0.12;
      ctx.globalAlpha = 0.5 - i * 0.05;
      ctx.beginPath();
      for (let k = 0; k <= 128; k++) {
        const a = (k / 128) * Math.PI * 2, raio = r + r * 0.055 * Math.cos(8 * a + fase) * (1 + 0.35 * Math.sin(t * 0.4 + a * 2));
        ctx[k ? 'lineTo' : 'moveTo'](w / 2 + raio * Math.cos(a), h / 2 + raio * Math.sin(a));
      }
      ctx.stroke();
    }
  };
  const obs = new ResizeObserver(() => { medir(); desenhar(performance.now()); });
  const passo = (ms) => { if (!canvas.isConnected) return obs.disconnect(); desenhar(ms); if (!quieto()) requestAnimationFrame(passo); };
  medir(); obs.observe(canvas); requestAnimationFrame(passo);
}
