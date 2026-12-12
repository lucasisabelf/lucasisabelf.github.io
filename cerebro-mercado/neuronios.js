/* THE BRAIN · o grafo desenhado como tecido nervoso, em 3D (canvas 2D com perspectiva, sem dependências).
 *
 * Neurônio: corpo celular irregular com núcleo e dendritos ramificados (forma estável por id), na cor da área.
 * Sinapse: um axônio curvo de um neurônio ao outro, terminando num botão sináptico.
 * Luz: pulsos correm pelo axônio com período fixo; quanto mais forte a sinapse, mais pulsos no mesmo intervalo
 * (k = 1 + round(5·força)). As áreas ficam em camadas de profundidade; arraste para girar, roda/pinça para aproximar.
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

  // camadas de profundidade por área (o eixo Z do 3D)
  const CAMADA = { conhecimento: -0.85, trabalho: -0.5, estudos: -0.16, dia: 0.08, hobby: 0.34, chat: 0.5, voce: 0.5, sono: 0.8 };
  const NS = 1.7; // as células são desenhadas maiores que no layout, para ler de perto

  class Neuronios {
    constructor(canvas, { onSelect } = {}) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.onSelect = onSelect || (() => {});
      this.nos = []; this.por = {}; this.sin = []; this.sel = null; this.hover = null;
      this.yaw = -0.4; this.pitch = 0.35; this.dist = 2.1; this.alvoDist = 2.1; this.mexeu = 0;
      this.reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.t0 = performance.now(); this.last = this.t0; this.quadros = 0; this.fps = 0; this.fpsT = this.t0;
      this._formas = {}; this.P = {};
      this._ligar();
      new ResizeObserver(() => this._tamanho()).observe(canvas);
      this._tamanho();
      const loop = (now) => { this._quadro(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    setRetrato(r) {
      const ns = r ? r.neuronios : [];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const n of ns) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      const span = (this.span = Math.max(600, x1 - x0, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      this.nos = ns.map((n) => ({ ...n, cor: n.kind === 'adr' ? ADR : COR[n.area] || COR.voce,
        wx: ((n.x - cx) / span) * 2, wy: ((n.y - cy) / span) * 2, wz: (CAMADA[n.area] ?? 0) + (rnd(n.id)() - 0.5) * 0.14 }));
      this.por = Object.fromEntries(this.nos.map((n) => [n.id, n]));
      for (const n of this.nos) if (!this._formas[n.id]) this._formas[n.id] = forma(n);
      this.sin = r ? r.sinapses.filter(([a, b]) => this.por[a] && this.por[b]).map(([a, b, f]) => {
        const A = this.por[a], B = this.por[b], g = rnd(a + b);
        const dx = B.wx - A.wx, dy = B.wy - A.wy, L = Math.hypot(dx, dy) || 1, curva = (g() - 0.5) * 0.5 * L;
        // o axônio curva num plano: o ponto de controle sai do meio, de lado e um pouco em profundidade
        return { a, b, forca: f, k: pulsos(f), fase: g(), cx: (A.wx + B.wx) / 2 - (dy / L) * curva, cy: (A.wy + B.wy) / 2 + (dx / L) * curva,
          cz: (A.wz + B.wz) / 2 + (g() - 0.5) * 0.25 };
      }) : [];
      window.__neuronios = { tela: (id) => (this.P[id] ? [this.P[id].x, this.P[id].y] : null), ids: this.nos.map((n) => n.id),
        neuronios: this.nos.length, sinapses: this.sin.map(({ a, b, forca, k }) => ({ a, b, forca, k })), periodo: PERIODO, fps: this.fps };
    }
    select(id) { this.sel = id; }
    distInicial() { return this.W < 600 ? 3.3 : 2.1; } // tela estreita: começa mais longe para caber tudo
    fit() { this.alvoDist = this.distInicial(); this.yaw = -0.4; this.pitch = 0.35; this.mexeu = 0; }
    zoom(f) { this.alvoDist = Math.min(8, Math.max(0.6, this.alvoDist * f)); this.mexeu = performance.now(); }

    _tamanho() {
      const r = this.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
      this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
      if (!this._ajustou && this.W > 1) { this._ajustou = true; this.dist = this.alvoDist = this.distInicial(); }
    }
    _proj(x, y, z) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const d = this.dist - z2;
      if (d <= 0.12) return null;
      const f = (Math.min(this.W, this.H) * 1.25) / d;
      return { x: this.W / 2 + x1 * f, y: this.H / 2 + y2 * f, d, k: (f * 2) / this.span }; // k: pixels por unidade do layout
    }
    _achar(px, py) {
      let melhor = null, d0 = Infinity;
      for (const n of this.nos) {
        const p = this.P[n.id]; if (!p) continue;
        const d = Math.hypot(p.x - px, p.y - py), lim = Math.max(10, SOMA * NS * p.k * 1.6);
        if (d < lim && p.d < d0) { d0 = p.d; melhor = n; }
      }
      return melhor;
    }
    _ligar() {
      const cv = this.cv, ptrs = new Map();
      let arr = null, pinca = null;
      cv.addEventListener('pointerdown', (e) => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
        if (ptrs.size === 1) arr = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moveu: 0 };
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.alvoDist }; arr = null; }
        cv.classList.add('arrastando'); this.mexeu = performance.now();
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect();
        if (!ptrs.has(e.pointerId)) { this.hover = this._achar(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = this.hover ? 'pointer' : ''; return; }
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinca && ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          this.alvoDist = Math.min(8, Math.max(0.6, pinca.dist * (pinca.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))));
        } else if (arr) {
          const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
          arr.moveu = Math.max(arr.moveu, Math.hypot(dx, dy));
          this.yaw = arr.yaw + dx * 0.006; this.pitch = Math.max(-1.2, Math.min(1.2, arr.pitch + dy * 0.005));
        }
        this.mexeu = performance.now();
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
      cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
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
      if (document.hidden || !this.cv.offsetParent) { this.last = now; return; }
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const t = (now - this.t0) / 1000;
      this.quadros++;
      if (now - this.fpsT > 1000) { this.fps = Math.round((this.quadros * 1000) / (now - this.fpsT)); this.quadros = 0; this.fpsT = now; if (window.__neuronios) window.__neuronios.fps = this.fps; }
      if (!this.reduz && now - this.mexeu > 3500) this.yaw += dt * 0.05; // gira devagar sozinho
      this.dist += (this.alvoDist - this.dist) * (1 - Math.pow(0.001, dt));
      const ctx = this.ctx, dpr = this.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      const P = (this.P = {});
      for (const n of this.nos) { const p = this._proj(n.wx, n.wy, n.wz); if (p) P[n.id] = p; }
      const prof = (p) => Math.max(0.3, Math.min(1, 2.2 / p.d)); // o que está longe esmaece

      // axônios: curva projetada + botão sináptico na chegada
      ctx.lineCap = 'round';
      const curvas = [];
      for (const s of this.sin) {
        const a = P[s.a], b = P[s.b], c = this._proj(s.cx, s.cy, s.cz);
        if (!a || !b || !c) continue;
        const A = this.por[s.a], km = (a.k + b.k) / 2 * NS, al = Math.min(prof(a), prof(b));
        const lig = this.sel && (s.a === this.sel || s.b === this.sel);
        curvas.push([s, a, b, c, A.cor, km]);
        ctx.strokeStyle = rgba(A.cor, ((lig ? 0.7 : 0.28) + 0.3 * s.forca) * al);
        ctx.lineWidth = Math.max(0.6, (1 + 4 * s.forca) * km * 0.9 * (lig ? 1.4 : 1));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(c.x, c.y, b.x, b.y); ctx.stroke();
        const u = 1 - (SOMA * NS * 1.35 * b.k) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        if (u > 0.5) {
          const bx = (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, by = (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y;
          ctx.fillStyle = rgba(A.cor, (0.55 + 0.4 * s.forca) * al);
          ctx.beginPath(); ctx.arc(bx, by, Math.max(1.2, (2.5 + 3 * s.forca) * km * 0.8), 0, Math.PI * 2); ctx.fill();
        }
      }
      // pulsos de luz: mais forte, mais pulsos no mesmo intervalo
      ctx.globalCompositeOperation = 'lighter';
      const vel = this.reduz ? 0.35 : 1;
      for (const [s, a, b, c, cor, km] of curvas) {
        for (let j = 0; j < s.k; j++) {
          const u = ((t * vel) / PERIODO + s.fase + j / s.k) % 1;
          const x = (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, y = (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y;
          const r = Math.max(1.6, 3 * km);
          ctx.drawImage(this._brilho(cor), x - r * 4, y - r * 4, r * 8, r * 8);
          ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // células, do fundo para a frente
      const ord = this.nos.filter((n) => P[n.id]).sort((x, y) => P[y.id].d - P[x.id].d);
      for (const n of ord) {
        const p = P[n.id], f = this._formas[n.id], k = p.k * NS, al = prof(p);
        const sel = n.id === this.sel, hov = this.hover && this.hover.id === n.id;
        ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * p.x, dpr * p.y);
        ctx.globalAlpha = al;
        if (n.kind === 'adr' || sel) ctx.drawImage(this._brilho(n.cor), -SOMA * 3, -SOMA * 3, SOMA * 6, SOMA * 6);
        ctx.setLineDash(n.hipotese ? [4, 4] : []);
        ctx.strokeStyle = rgba(n.cor, 0.75); ctx.lineWidth = Math.max(1 / k, 2.2); ctx.stroke(f.dend);
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(n.cor, sel || hov ? 0.55 : 0.32); ctx.fill(f.soma);
        ctx.strokeStyle = sel ? '#fff' : rgba(n.cor, 0.95); ctx.lineWidth = Math.max(1 / k, sel ? 3 : 2); ctx.stroke(f.soma);
        ctx.fillStyle = rgba(n.kind === 'adr' ? [60, 40, 0] : [12, 17, 27], 0.85); ctx.beginPath(); ctx.arc(0, 0, f.nucleo, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(n.cor, 0.9); ctx.beginPath(); ctx.arc(0, 0, f.nucleo * 0.45, 0, Math.PI * 2); ctx.fill();
        // o nome, em pixels de tela, só quando a célula está perto o bastante
        const fs = Math.min(15, 13 * k * 1.6);
        if (fs >= 8.5) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.font = `600 ${fs.toFixed(1)}px 'Segoe UI', system-ui, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          const y = p.y + SOMA * 2.7 * k, w = ctx.measureText(n.titulo).width;
          ctx.fillStyle = 'rgba(12,17,27,0.75)'; ctx.fillRect(p.x - w / 2 - 4, y - 2, w + 8, fs + 5);
          ctx.fillStyle = sel ? '#fff' : n.kind === 'adr' ? rgba(ADR, 1) : '#dfe8f3';
          ctx.fillText(n.titulo, p.x, y);
        }
        ctx.globalAlpha = 1;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  window.Neuronios = Neuronios;
})();
