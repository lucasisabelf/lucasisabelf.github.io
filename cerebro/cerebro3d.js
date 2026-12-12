/* THE BRAIN · o cérebro em 3D holográfico (canvas 2D, sem dependências; na linha do AIOrb do Bob).
 *
 * Retângulos são neurônios, linhas são sinapses. Em cada sinapse correm pulsos de luz com período fixo:
 * quanto mais forte a sinapse, mais pulsos passam no mesmo intervalo (k = 1 + round(5·força)).
 * X e Y vêm do layout do retrato; Z separa as áreas em camadas. Arraste para orbitar, roda/pinça para aproximar.
 */
(() => {
  'use strict';

  const COR = {
    trabalho: [90, 160, 255], estudos: [180, 140, 255], hobby: [79, 209, 165], dia: [232, 192, 106],
    sono: [125, 140, 235], chat: [242, 139, 130], voce: [201, 212, 227], conhecimento: [70, 220, 240],
  };
  const ADR = [255, 209, 102];
  const CAMADA = { conhecimento: -0.85, trabalho: -0.5, estudos: -0.16, dia: 0.08, hobby: 0.34, chat: 0.5, voce: 0.5, sono: 0.8 };
  const PERIODO = 2.4; // s: o mesmo intervalo para todas as sinapses
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000; };
  const pulsos = (forca) => 1 + Math.round(5 * Math.max(0, Math.min(1, forca)));

  class Cerebro3D {
    constructor(canvas, { onSelect } = {}) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.onSelect = onSelect || (() => {});
      this.nos = []; this.sin = []; this.por = {};
      this.yaw = -0.45; this.pitch = 0.42; this.dist = 2.3; this.alvoDist = 2.3;
      this.sel = null; this.hover = null;
      this.ultimaMexida = 0;
      this.reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.t0 = performance.now(); this.last = this.t0; this.quadros = 0; this.fps = 0; this.fpsT = this.t0;
      this.rects = [];
      this._scan = null;
      this._ligar();
      new ResizeObserver(() => this._tamanho()).observe(canvas);
      this._tamanho();
      const loop = (now) => { this._quadro(now); this.raf = requestAnimationFrame(loop); };
      this.raf = requestAnimationFrame(loop);
    }

    // -- dados ------------------------------------------------------------------------------------
    setRetrato(r) {
      const ns = r ? r.neuronios : [];
      if (!ns.length) { this.nos = []; this.sin = []; this.por = {}; return; }
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const n of ns) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      const span = Math.max(600, x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      this.span = span;
      const antes = this.por;
      this.nos = ns.map((n) => {
        const w = Math.max(120, 7.4 * n.titulo.length + 48);
        const z = (CAMADA[n.area] ?? 0) + (hash(n.id) - 0.5) * 0.12;
        const NS = 1.8; // neurônios maiores que no layout: no 3D o texto precisa caber de perto
        return { ...n, wx: ((n.x - cx) / span) * 2, wy: ((n.y - cy) / span) * 2, wz: z, ww: (w / span) * 2 * NS, wh: (48 / span) * 2 * NS,
          cor: n.kind === 'adr' ? ADR : COR[n.area] || COR.voce, nasceu: antes[n.id] ? antes[n.id].nasceu : performance.now() };
      });
      this.por = Object.fromEntries(this.nos.map((n) => [n.id, n]));
      this.chao = Math.max(...this.nos.map((n) => n.wy)) + 0.25;
      this.sin = r.sinapses.filter(([a, b]) => this.por[a] && this.por[b]).map(([a, b, f]) => ({ a, b, forca: f, k: pulsos(f), fase: hash(a + b) }));
      window.__cerebro3d = { neuronios: this.nos.length, sinapses: this.sin.map(({ a, b, forca, k }) => ({ a, b, forca, k })), periodo: PERIODO, fps: this.fps };
    }
    select(id) { this.sel = id; }
    zoom(f) { this.alvoDist = Math.min(9, Math.max(0.8, this.alvoDist * f)); this.ultimaMexida = performance.now(); }
    fit() { this.alvoDist = 2.3; this.yaw = -0.45; this.pitch = 0.42; this.ultimaMexida = 0; }

    // -- câmera -----------------------------------------------------------------------------------
    _tamanho() {
      const r = this.cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
      this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
      this._scan = null;
    }
    _proj(x, y, z) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const d = this.dist - z2;
      if (d <= 0.15) return null;
      const f = (Math.min(this.W, this.H) * 0.95) / d;
      return { x: this.W / 2 + x1 * f, y: this.H / 2 + y2 * f, f, d };
    }

    // -- interação -------------------------------------------------------------------------------
    _ligar() {
      const cv = this.cv, ptrs = new Map();
      let arr = null, pinca = null;
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', (e) => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        cv.setPointerCapture(e.pointerId);
        if (ptrs.size === 1) arr = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moveu: 0 };
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.alvoDist }; arr = null; }
        this.ultimaMexida = performance.now();
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect();
        if (!ptrs.has(e.pointerId)) { this.hover = this._achar(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = this.hover ? 'pointer' : 'grab'; return; }
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinca && ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          this.alvoDist = Math.min(9, Math.max(0.8, pinca.dist * (pinca.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))));
        } else if (arr) {
          const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
          arr.moveu = Math.max(arr.moveu, Math.hypot(dx, dy));
          this.yaw = arr.yaw + dx * 0.006;
          this.pitch = Math.max(-1.2, Math.min(1.2, arr.pitch + dy * 0.005));
        }
        this.ultimaMexida = performance.now();
      });
      const solta = (e) => {
        const r = cv.getBoundingClientRect();
        if (arr && arr.moveu < 5 && ptrs.size === 1) {
          const n = this._achar(e.clientX - r.left, e.clientY - r.top);
          this.sel = n ? n.id : null;
          this.onSelect(this.sel);
        }
        ptrs.delete(e.pointerId);
        if (ptrs.size < 2) pinca = null;
        if (!ptrs.size) arr = null;
      };
      cv.addEventListener('pointerup', solta);
      cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); arr = null; pinca = null; });
      cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    }
    _achar(x, y) {
      for (let i = this.rects.length - 1; i >= 0; i--) {
        const r = this.rects[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.n;
      }
      return null;
    }

    // -- desenho ---------------------------------------------------------------------------------
    _scanlines() {
      const c = document.createElement('canvas');
      c.width = 4; c.height = 4;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(140,230,255,0.05)';
      g.fillRect(0, 0, 4, 1);
      return this.ctx.createPattern(c, 'repeat');
    }
    _quadro(now) {
      if (document.hidden || !this.cv.offsetParent) { this.last = now; return; }
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const t = (now - this.t0) / 1000;
      this.quadros++;
      if (now - this.fpsT > 1000) {
        this.fps = Math.round((this.quadros * 1000) / (now - this.fpsT)); this.quadros = 0; this.fpsT = now;
        // aparelho lento: menos rastro e sem varredura (com folga para não ficar alternando)
        if (this.fps < 22) this.leve = true; else if (this.fps > 45) this.leve = false;
        if (window.__cerebro3d) { window.__cerebro3d.fps = this.fps; window.__cerebro3d.leve = !!this.leve; }
      }
      if (!this.reduz && now - this.ultimaMexida > 3000) this.yaw += dt * 0.06;
      this.dist += (this.alvoDist - this.dist) * (1 - Math.pow(0.001, dt));

      const ctx = this.ctx, W = this.W, H = this.H;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // aura (hub-bg) e grade do chão
      const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.65);
      g.addColorStop(0, 'rgba(70,110,255,0.16)'); g.addColorStop(0.5, 'rgba(70,220,240,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) {
        for (const [ax, az, bx, bz] of [[i / 4, -2, i / 4, 2], [-2, i / 4, 2, i / 4]]) {
          const a = this._proj(ax, this.chao || 1, az), b = this._proj(bx, this.chao || 1, bz);
          if (!a || !b) continue;
          ctx.strokeStyle = `rgba(70,220,240,${0.07 * Math.min(1, 2.4 / ((a.d + b.d) / 2))})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }

      // projeção dos neurônios
      const P = {};
      for (const n of this.nos) { const p = this._proj(n.wx, n.wy, n.wz); if (p) P[n.id] = p; }

      // sinapses: linha fraca + pulsos (mais forte = mais pulsos no mesmo período)
      ctx.lineCap = 'round';
      for (const s of this.sin) {
        const a = P[s.a], b = P[s.b];
        if (!a || !b) continue;
        const ca = this.por[s.a].cor, cb = this.por[s.b].cor;
        const lig = this.sel && (s.a === this.sel || s.b === this.sel);
        void cb;
        ctx.strokeStyle = rgba(ca, (lig ? 0.55 : 0.12) + 0.25 * s.forca);
        ctx.lineWidth = (0.6 + 2.2 * s.forca) * Math.min(1.6, (a.f + b.f) / 2 / (Math.min(W, H) * 0.32));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      const vel = this.reduz ? 0.35 : 1;
      for (const s of this.sin) {
        const A = this.por[s.a], B = this.por[s.b];
        if (!P[s.a] || !P[s.b]) continue;
        for (let j = 0; j < s.k; j++) {
          const ph = ((t * vel) / PERIODO + s.fase + j / s.k) % 1;
          for (let rastro = 0; rastro < (this.leve ? 1 : 4); rastro++) {
            const u = ph - rastro * 0.018;
            if (u < 0) continue;
            const p = this._proj(A.wx + (B.wx - A.wx) * u, A.wy + (B.wy - A.wy) * u, A.wz + (B.wz - A.wz) * u);
            if (!p) continue;
            const c = u < 0.5 ? A.cor : B.cor;
            const r = Math.max(1, p.f * 0.004) * (1 - rastro * 0.22);
            ctx.fillStyle = rgba(c, (0.9 - rastro * 0.22) * (0.55 + 0.45 * s.forca));
            ctx.beginPath(); ctx.arc(p.x, p.y, r * (rastro ? 1 : 1.6), 0, Math.PI * 2); ctx.fill();
            if (!rastro) { const g = this._brilho(c); ctx.drawImage(g, p.x - r * 6, p.y - r * 6, r * 12, r * 12); }
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // neurônios (do mais fundo para o mais perto): retângulos holográficos
      const ord = this.nos.filter((n) => P[n.id]).sort((a, b) => P[b.id].d - P[a.id].d);
      this.rects = [];
      const flick = 0.93 + 0.07 * Math.sin(t * 7.3) * Math.sin(t * 2.1);
      for (const n of ord) {
        const p = P[n.id];
        const w = n.ww * p.f, h = n.wh * p.f;
        const x = p.x - w / 2, y = p.y - h / 2;
        const nasc = Math.min(1, (now - n.nasceu) / 900);
        const sel = n.id === this.sel, hov = this.hover && n.id === this.hover.id;
        const prof = Math.max(0.25, Math.min(1, 2.6 / p.d));
        const a = prof * flick * nasc;
        const raio = Math.min(10, h * 0.25);
        // halo
        ctx.strokeStyle = rgba(n.cor, 0.12 * a * (sel ? 2.5 : 1));
        ctx.lineWidth = sel ? 9 : 6;
        this._ret(x, y, w, h, raio); ctx.stroke();
        // vidro
        ctx.fillStyle = rgba([10, 18, 32], 0.62 * a); this._ret(x, y, w, h, raio); ctx.fill();
        ctx.fillStyle = rgba(n.cor, 0.13 * a); ctx.fillRect(x + 1, y + 1, w - 2, Math.max(1, h * 0.42));
        // borda
        ctx.setLineDash(n.hipotese ? [5, 4] : []);
        ctx.strokeStyle = rgba(sel || hov ? [255, 255, 255] : n.cor, (sel ? 0.95 : 0.75) * a);
        ctx.lineWidth = sel ? 2 : 1.2;
        this._ret(x, y, w, h, raio); ctx.stroke();
        ctx.setLineDash([]);
        // texto, só de perto
        const fs = (13 * h) / 48;
        if (fs >= 4.2) {
          ctx.save();
          this._ret(x, y, w, h, raio); ctx.clip();
          ctx.fillStyle = rgba([236, 244, 252], 0.95 * a);
          ctx.font = `600 ${fs.toFixed(1)}px Manrope, 'Segoe UI', system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillText(n.titulo, x + fs * 1.05, y + h * 0.38);
          ctx.fillStyle = rgba(n.cor, 0.85 * a);
          ctx.font = `${(fs * 0.78).toFixed(1)}px 'JetBrains Mono', ui-monospace, monospace`;
          ctx.fillText(`${(n.area || '').toUpperCase()} · PY ${Math.round((n.py || 0) * 100)}%${n.adr ? ' · ' + n.adr : ''}`, x + fs * 1.05, y + h * 0.72);
          ctx.restore();
        }
        this.rects.push({ x, y, w, h, n });
      }

      // varredura holográfica
      if (this.leve) return;
      if (!this._scan) this._scan = this._scanlines();
      ctx.fillStyle = this._scan; ctx.fillRect(0, 0, W, H);
      const sy = ((t * 0.12) % 1.2 - 0.1) * H;
      const sg = ctx.createLinearGradient(0, sy - 40, 0, sy + 40);
      sg.addColorStop(0, 'rgba(70,220,240,0)'); sg.addColorStop(0.5, 'rgba(70,220,240,0.06)'); sg.addColorStop(1, 'rgba(70,220,240,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, sy - 40, W, 80);
    }
    _brilho(c) {
      const k = c.join(',');
      this._sprites ||= {};
      if (!this._sprites[k]) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 48;
        const g = cv.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
        gr.addColorStop(0, rgba(c, 0.45)); gr.addColorStop(1, rgba(c, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
        this._sprites[k] = cv;
      }
      return this._sprites[k];
    }
    _ret(x, y, w, h, r) {
      const c = this.ctx;
      c.beginPath();
      c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
      c.closePath();
    }
  }

  window.Cerebro3D = Cerebro3D;
  window.Cerebro3D.pulsos = pulsos;
})();
