/* THE BRAIN · o grafo desenhado como tecido nervoso (canvas 2D, plano, sem dependências).
 *
 * Neurônio: corpo celular irregular com núcleo e dendritos ramificados (forma estável por id), na cor da área.
 * Sinapse: um axônio curvo de um neurônio ao outro, terminando num botão sináptico.
 * Luz: pulsos correm pelo axônio com período fixo; quanto mais forte a sinapse, mais pulsos no mesmo intervalo
 * (k = 1 + round(5·força)). Arraste para mover, roda/pinça para aproximar, toque num neurônio para abrir o documento.
 */
(() => {
  'use strict';

  const COR = {
    trabalho: [90, 160, 255], estudos: [180, 140, 255], hobby: [79, 209, 165], dia: [232, 192, 106],
    sono: [125, 140, 235], chat: [242, 139, 130], voce: [201, 212, 227], conhecimento: [70, 220, 240],
  };
  const ADR = [255, 209, 102];
  const PERIODO = 2.4;
  const SOMA = 17; // raio do corpo celular, em unidades do layout
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const pulsos = (f) => 1 + Math.round(5 * Math.max(0, Math.min(1, f)));
  function rnd(seed) { // gerador determinístico por id: a forma do neurônio não muda entre recargas
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  }

  function forma(n) {
    const r = rnd(n.id);
    const soma = new Path2D();
    const pts = 11;
    for (let k = 0; k <= pts; k++) {
      const a = (k / pts) * Math.PI * 2, rr = SOMA * (0.82 + 0.3 * r());
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.9;
      if (!k) soma.moveTo(x, y); else soma.lineTo(x, y);
    }
    soma.closePath();
    const dend = new Path2D();
    const nd = 5 + Math.floor(r() * 3);
    for (let k = 0; k < nd; k++) {
      const a = (k / nd) * Math.PI * 2 + r() * 0.6;
      const L = SOMA * (1.3 + r() * 1.4);
      const x0 = Math.cos(a) * SOMA * 0.8, y0 = Math.sin(a) * SOMA * 0.8;
      const x1 = Math.cos(a) * (SOMA + L), y1 = Math.sin(a) * (SOMA + L);
      const cx = Math.cos(a + 0.5 * (r() - 0.5)) * (SOMA + L * 0.5), cy = Math.sin(a + 0.5 * (r() - 0.5)) * (SOMA + L * 0.5);
      dend.moveTo(x0, y0); dend.quadraticCurveTo(cx, cy, x1, y1);
      for (const s of [-1, 1]) { // a ponta se ramifica
        if (r() < 0.35) continue;
        const b = a + s * (0.35 + r() * 0.4), l2 = L * (0.35 + r() * 0.3);
        dend.moveTo(x1, y1); dend.lineTo(x1 + Math.cos(b) * l2, y1 + Math.sin(b) * l2);
      }
    }
    return { soma, dend, nucleo: SOMA * (0.32 + 0.08 * r()) };
  }

  class Neuronios {
    constructor(canvas, { onSelect } = {}) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.onSelect = onSelect || (() => {});
      this.nos = []; this.por = {}; this.sin = []; this.sel = null; this.hover = null; this.view = null;
      this.reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.t0 = performance.now(); this.quadros = 0; this.fps = 0; this.fpsT = this.t0;
      this._formas = {};
      this._ligar();
      new ResizeObserver(() => this._tamanho()).observe(canvas);
      this._tamanho();
      const loop = (now) => { this._quadro(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    setRetrato(r) {
      this.nos = r ? r.neuronios.map((n) => ({ ...n, cor: n.kind === 'adr' ? ADR : COR[n.area] || COR.voce })) : [];
      this.por = Object.fromEntries(this.nos.map((n) => [n.id, n]));
      for (const n of this.nos) if (!this._formas[n.id]) this._formas[n.id] = forma(n);
      this.sin = r ? r.sinapses.filter(([a, b]) => this.por[a] && this.por[b]).map(([a, b, f]) => {
        const A = this.por[a], B = this.por[b], g = rnd(a + b);
        const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
        const curva = (g() - 0.5) * 0.5 * L; // axônio curvo, para um lado ou para o outro
        return { a, b, forca: f, k: pulsos(f), fase: g(), cx: (A.x + B.x) / 2 - (dy / L) * curva, cy: (A.y + B.y) / 2 + (dx / L) * curva };
      }) : [];
      if (!this.view) this.fit();
      window.__neuronios = { tela: (id) => { const n = this.por[id], v = this.view; return n && v ? [(n.x - v.x) * v.s, (n.y - v.y) * v.s] : null; },
        ids: this.nos.map((n) => n.id), neuronios: this.nos.length, sinapses: this.sin.map(({ a, b, forca, k }) => ({ a, b, forca, k })), periodo: PERIODO, fps: this.fps };
    }
    select(id) { this.sel = id; }
    fit() {
      if (!this.nos.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of this.nos) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      const mx = SOMA * 5 + 120, my = SOMA * 5; // de lado sobra espaço para os nomes
      const s = Math.min(this.W / (x1 - x0 + 2 * mx), this.H / (y1 - y0 + 2 * my), 1.6);
      this.view = { s, x: (x0 + x1) / 2 - this.W / 2 / s, y: (y0 + y1) / 2 - this.H / 2 / s };
    }
    zoom(f, px = this.W / 2, py = this.H / 2) {
      const v = this.view; if (!v) return;
      const s = Math.min(6, Math.max(0.08, v.s / f));
      const wx = v.x + px / v.s, wy = v.y + py / v.s;
      this.view = { s, x: wx - px / s, y: wy - py / s };
    }

    _tamanho() {
      const r = this.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const antes = this.W;
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
      this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
      if (!antes || antes < 2) this.view = null, this.nos.length && this.fit();
    }
    _mundo(px, py) { return [this.view.x + px / this.view.s, this.view.y + py / this.view.s]; }
    _achar(px, py) {
      if (!this.view) return null;
      const [x, y] = this._mundo(px, py);
      let melhor = null, d0 = (SOMA * 1.6) ** 2;
      for (const n of this.nos) { const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < d0) { d0 = d; melhor = n; } }
      return melhor;
    }
    _ligar() {
      const cv = this.cv, ptrs = new Map();
      let arr = null, pinca = null;
      cv.addEventListener('pointerdown', (e) => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
        if (ptrs.size === 1 && this.view) arr = { x: e.clientX, y: e.clientY, v: { ...this.view }, moveu: 0 };
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), v: { ...this.view } }; arr = null; }
        cv.classList.add('arrastando');
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect();
        if (!ptrs.has(e.pointerId)) { this.hover = this._achar(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = this.hover ? 'pointer' : ''; return; }
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinca && ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          this.view = { ...pinca.v };
          this.zoom(pinca.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        } else if (arr) {
          const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
          arr.moveu = Math.max(arr.moveu, Math.hypot(dx, dy));
          this.view = { ...arr.v, x: arr.v.x - dx / arr.v.s, y: arr.v.y - dy / arr.v.s };
        }
      });
      const solta = (e) => {
        const r = cv.getBoundingClientRect();
        if (arr && arr.moveu < 5 && ptrs.size === 1) { const n = this._achar(e.clientX - r.left, e.clientY - r.top); this.sel = n ? n.id : null; this.onSelect(this.sel); }
        ptrs.delete(e.pointerId);
        if (ptrs.size < 2) pinca = null;
        if (!ptrs.size) { arr = null; cv.classList.remove('arrastando'); }
      };
      cv.addEventListener('pointerup', solta);
      cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); arr = null; pinca = null; cv.classList.remove('arrastando'); });
      cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    }
    _brilho(c) {
      const k = c.join(','); this._sprites ||= {};
      if (!this._sprites[k]) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 48;
        const g = cv.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
        gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(1, rgba(c, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 48, 48); this._sprites[k] = cv;
      }
      return this._sprites[k];
    }

    _quadro(now) {
      if (document.hidden || !this.cv.offsetParent || !this.view) return;
      const t = (now - this.t0) / 1000;
      this.quadros++;
      if (now - this.fpsT > 1000) { this.fps = Math.round((this.quadros * 1000) / (now - this.fpsT)); this.quadros = 0; this.fpsT = now; if (window.__neuronios) window.__neuronios.fps = this.fps; }
      const ctx = this.ctx, v = this.view;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      ctx.setTransform(this.dpr * v.s, 0, 0, this.dpr * v.s, -v.x * v.s * this.dpr, -v.y * v.s * this.dpr);
      const px = 1 / v.s; // um pixel da tela, em unidades do mundo

      // axônios (sinapses): curva + botão sináptico na chegada
      ctx.lineCap = 'round';
      for (const s of this.sin) {
        const A = this.por[s.a], B = this.por[s.b];
        const lig = this.sel && (s.a === this.sel || s.b === this.sel);
        ctx.strokeStyle = rgba(A.cor, (lig ? 0.7 : 0.28) + 0.3 * s.forca);
        ctx.lineWidth = Math.max(px, (1 + 4 * s.forca) * (lig ? 1.4 : 1));
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(s.cx, s.cy, B.x, B.y); ctx.stroke();
        // botão sináptico: um pouco antes do corpo de B, na direção da curva
        const u = 1 - (SOMA * 1.35) / Math.max(SOMA * 3, Math.hypot(B.x - A.x, B.y - A.y));
        const bx = (1 - u) ** 2 * A.x + 2 * (1 - u) * u * s.cx + u * u * B.x, by = (1 - u) ** 2 * A.y + 2 * (1 - u) * u * s.cy + u * u * B.y;
        ctx.fillStyle = rgba(A.cor, 0.55 + 0.4 * s.forca);
        ctx.beginPath(); ctx.arc(bx, by, 2.5 + 3 * s.forca, 0, Math.PI * 2); ctx.fill();
      }
      // pulsos de luz pelo axônio
      ctx.globalCompositeOperation = 'lighter';
      const vel = this.reduz ? 0.35 : 1;
      for (const s of this.sin) {
        const A = this.por[s.a], B = this.por[s.b];
        for (let j = 0; j < s.k; j++) {
          const u = ((t * vel) / PERIODO + s.fase + j / s.k) % 1;
          const x = (1 - u) ** 2 * A.x + 2 * (1 - u) * u * s.cx + u * u * B.x, y = (1 - u) ** 2 * A.y + 2 * (1 - u) * u * s.cy + u * u * B.y;
          const r = Math.max(2.4 * px, 2);
          ctx.drawImage(this._brilho(A.cor), x - r * 4, y - r * 4, r * 8, r * 8);
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // neurônios: dendritos, corpo celular, núcleo e o nome
      for (const n of this.nos) {
        const f = this._formas[n.id];
        const sel = n.id === this.sel, hov = this.hover && this.hover.id === n.id;
        ctx.save(); ctx.translate(n.x, n.y);
        if (n.kind === 'adr' || sel) { ctx.drawImage(this._brilho(n.cor), -SOMA * 3, -SOMA * 3, SOMA * 6, SOMA * 6); }
        ctx.setLineDash(n.hipotese ? [4, 4] : []);
        ctx.strokeStyle = rgba(n.cor, 0.75); ctx.lineWidth = Math.max(px, 2.2);
        ctx.stroke(f.dend);
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(n.cor, sel || hov ? 0.55 : 0.32); ctx.fill(f.soma);
        ctx.strokeStyle = sel ? '#fff' : rgba(n.cor, 0.95); ctx.lineWidth = Math.max(px, sel ? 3 : 2); ctx.stroke(f.soma);
        ctx.fillStyle = rgba(n.kind === 'adr' ? [60, 40, 0] : [12, 17, 27], 0.85);
        ctx.beginPath(); ctx.arc(0, 0, f.nucleo, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(n.cor, 0.9); ctx.beginPath(); ctx.arc(0, 0, f.nucleo * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // nomes por cima de tudo (só de perto o bastante para ler)
      if (v.s > 0.27) {
        ctx.font = `600 ${13 * px}px 'Segoe UI', system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        for (const n of this.nos) {
          const y = n.y + SOMA * 2.9;
          const w = ctx.measureText(n.titulo).width;
          ctx.fillStyle = 'rgba(12,17,27,0.78)';
          ctx.fillRect(n.x - w / 2 - 4 * px, y - 2 * px, w + 8 * px, 17 * px);
          ctx.fillStyle = n.id === this.sel ? '#fff' : n.kind === 'adr' ? rgba(ADR, 1) : '#dfe8f3';
          ctx.fillText(n.titulo, n.x, y);
        }
      }
    }
  }

  window.Neuronios = Neuronios;
})();
