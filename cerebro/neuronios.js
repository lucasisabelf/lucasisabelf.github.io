/* THE BRAIN · o cérebro como tecido nervoso vivo, em 3D (canvas 2D com perspectiva, sem dependências).
 *
 * Neurônio: corpo celular irregular com núcleo e dendritos (forma estável por id), na cor da área. Respira, flutua,
 *   balança os dendritos e acende quando um pulso chega. De longe vira ponto de luz; de perto mostra o nome e os anéis
 *   (Python/IA e vida que resta).
 * Sinapse: um axônio que afina da saída para a chegada, em gradiente de cor, com mielina nas fortes, botão sináptico,
 *   fenda e receptor. A luz corre pelo axônio: k = 1 + round(5·força) pulsos no mesmo período, então a forte acende mais.
 * Navegação de mapa: um dedo (ou o mouse) arrasta a vista; dois dedos: pinça aproxima no ponto entre os dedos, torcer
 *   gira e subir/descer juntos inclina; roda aproxima no cursor; botão direito gira; toque duplo voa até o neurônio.
 */
(() => {
  'use strict';

  const COR = {
    trabalho: [90, 160, 255], estudos: [180, 140, 255], hobby: [79, 209, 165], dia: [232, 192, 106],
    sono: [125, 140, 235], chat: [242, 139, 130], voce: [201, 212, 227], conhecimento: [70, 220, 240],
  };
  const ADR = [255, 209, 102];
  const PY = [70, 220, 200], IA = [180, 140, 255];
  const PERIODO = 2.4;
  const SOMA = 17; // raio do corpo celular, em unidades do layout
  const NS = 1.7; // as células são desenhadas maiores que no layout
  const CAMADA = { conhecimento: -0.85, trabalho: -0.5, estudos: -0.16, dia: 0.08, hobby: 0.34, chat: 0.5, voce: 0.5, sono: 0.8 };
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const pulsos = (f) => 1 + Math.round(5 * Math.max(0, Math.min(1, f)));
  const suave = (t) => t * t * (3 - 2 * t);
  function rnd(seed) {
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
      for (const s of [-1, 1]) {
        if (r() < 0.35) continue;
        const b = a + s * (0.35 + r() * 0.4), l2 = L * (0.35 + r() * 0.3);
        dend.moveTo(x1, y1); dend.lineTo(x1 + Math.cos(b) * l2, y1 + Math.sin(b) * l2);
      }
    }
    return { soma, dend, nucleo: SOMA * (0.32 + 0.08 * r()), fase: r() * Math.PI * 2, freq: 0.8 + r() * 0.7 };
  }

  class Neuronios {
    constructor(canvas, { onSelect, debug } = {}) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.debug = debug || {};
      this.onSelect = onSelect || (() => {});
      this.nos = []; this.por = {}; this.sin = []; this.saindo = [];
      this.sel = null; this.hover = null; this.ocultas = new Set();
      this.alvo = { x: 0, y: 0, z: 0 }; this.yaw = -0.4; this.pitch = 0.35; this.dist = 2.1;
      this.voo = null; this.inercia = null; this.passeio = null; this.giro = null;
      this.reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.t0 = performance.now(); this.last = this.t0; this.quadros = 0; this.fps = 60; this.fpsT = this.t0; this.leve = false; this.quadrosLeves = 0;
      this._formas = {}; this.P = {};
      this._ligar();
      new ResizeObserver(() => this._tamanho()).observe(canvas);
      this._tamanho();
      const loop = (now) => { this._quadro(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    // -- dados ----------------------------------------------------------------------------------------
    setRetrato(r) {
      const ns = r ? r.neuronios : [];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const n of ns) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      this.span = Math.max(600, 160 * Math.sqrt(ns.length)); // células do mesmo tamanho aparente, com poucos ou muitos neurônios
      // o retrato pode vir numa coluna com pontos isolados: metade da posição é a do retrato, metade é a ordem, para ocupar o quadro
      const espalhar = (c, a, b) => {
        const ordem = ns.map((n) => n.id).sort((i, j) => porId[i][c] - porId[j][c]), u = Math.max(1, ns.length - 1);
        return Object.fromEntries(ordem.map((id, i) => [id, (porId[id][c] - a) / Math.max(1, b - a) + i / u - 1]));
      };
      const porId = Object.fromEntries(ns.map((n) => [n.id, n]));
      const ex = espalhar('x', x0, x1), ey = espalhar('y', y0, y1);
      const antes = this.por, agora = performance.now();
      // quem sumiu do retrato encolhe e esmaece antes de sair
      for (const n of this.nos) if (!ns.some((m) => m.id === n.id)) this.saindo.push({ ...n, morreu: agora });
      this.nos = ns.map((n) => {
        const a = antes[n.id];
        return { ...n, cor: n.kind === 'adr' ? ADR : COR[n.area] || COR.voce, nasceu: a ? a.nasceu : (Object.keys(antes).length ? agora : agora - 2000),
          ex: ex[n.id], ey: ey[n.id], wx: 0, wy: 0, wz: (CAMADA[n.area] ?? 0) + (rnd(n.id)() - 0.5) * 0.14,
          dx: a ? a.dx : 0, dy: a ? a.dy : 0, dz: a ? a.dz : 0, vx: 0, vy: 0, vz: 0, disparo: a ? a.disparo : 0 };
      });
      this.por = Object.fromEntries(this.nos.map((n) => [n.id, n]));
      for (const n of this.nos) if (!this._formas[n.id]) this._formas[n.id] = forma(n);
      this.sin = r ? r.sinapses.filter(([a, b]) => this.por[a] && this.por[b]).map(([a, b, f]) => {
        const g = rnd(a + b), curva = (g() - 0.5) * 0.5;
        return { a, b, forca: f, k: pulsos(f), fase: g(), curva, ox: 0, oy: 0, oz: (g() - 0.5) * 0.25, ult: [] };
      }) : [];
      this._posicionar();
      this.viz = {};
      for (const s of this.sin) { (this.viz[s.a] ||= []).push([s.b, s.forca]); (this.viz[s.b] ||= []).push([s.a, s.forca]); }
      // os mais ligados aparecem com nome mesmo de longe
      this.principais = new Set(this.nos.slice().sort((a, b) => (this.viz[b.id]?.length || 0) - (this.viz[a.id]?.length || 0)).slice(0, 10).map((n) => n.id));
      if (!this._mexeu) this._enquadrar();
      this._expor();
    }
    /** Posição de cada neurônio, na proporção do quadro (largo no computador, alto no celular). */
    _posicionar() {
      const larg = Math.min(1.7, Math.max(0.8, (this.W || 1) / (this.H || 1)));
      for (const n of this.nos) { n.wx = n.ex * larg; n.wy = n.ey; }
      for (const s of this.sin) {
        const A = this.por[s.a], B = this.por[s.b];
        s.ox = -(B.wy - A.wy) * s.curva; s.oy = (B.wx - A.wx) * s.curva;
      }
    }
    _expor() {
      window.__neuronios = {
        tela: (id) => (this.P[id] ? [this.P[id].x, this.P[id].y] : null), ids: this.nos.map((n) => n.id),
        neuronios: this.nos.length, visiveis: this.nos.filter((n) => !this.ocultas.has(this._area(n))).length,
        sinapses: this.sin.map(({ a, b, forca, k }) => ({ a, b, forca, k })), periodo: PERIODO,
      };
      // a câmera e a seleção, sempre do momento da leitura
      const eu = this;
      Object.defineProperties(window.__neuronios, {
        alvo: { get: () => ({ ...eu.alvo }), enumerable: true }, dist: { get: () => eu.dist, enumerable: true }, yaw: { get: () => eu.yaw, enumerable: true }, pitch: { get: () => eu.pitch, enumerable: true },
        selecionado: { get: () => eu.sel, enumerable: true }, passeio: { get: () => Boolean(eu.passeio), enumerable: true }, fps: { get: () => eu.fps, enumerable: true },
      });
    }
    _area(n) { return n.kind === 'adr' ? 'adr' : n.area; }
    vizinhos(id) { return (this.viz[id] || []).slice().sort((x, y) => y[1] - x[1]); }
    areas() { return [...new Set(this.nos.map((n) => this._area(n)))]; }
    filtrar(ocultas) { this.ocultas = new Set(ocultas); this._expor(); }

    // -- câmera ---------------------------------------------------------------------------------------
    _tamanho() {
      // aparelho lento: desenha com menos pixels (o navegador amplia), o que mais pesa no canvas sem placa de vídeo
      const r = this.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2) * (this.leve ? 0.55 : 1);
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
      this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
      if (!this._mexeu && this.nos.length) { this._posicionar(); this._enquadrar(); }
    }
    /** A câmera em que o cérebro inteiro cabe no quadro (com folga para os botões e os nomes). */
    _tudo() {
      const antes = { alvo: this.alvo, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
      const tela = { alvo: { x: 0, y: 0, z: 0 }, dist: 2.1, yaw: -0.4, pitch: 0.35 };
      Object.assign(this, tela);
      const topo = 62, pe = this.W < 600 ? 122 : 66; // no celular, os botões ficam embaixo
      for (let d = 1; d < 9; d += 0.05) {
        this.alvo = { x: 0, y: 0, z: 0 }; this.dist = d;
        const ps = this.nos.map((n) => this._proj(n.wx, n.wy, n.wz));
        if (ps.some((p) => !p)) continue;
        const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (x1 - x0 > this.W * 0.86 || y1 - y0 > this.H - topo - pe) continue;
        tela.alvo = this._telaParaMundo((x0 + x1) / 2 - this.W / 2, (y0 + y1) / 2 - (topo + this.H - pe) / 2);
        tela.dist = d;
        break;
      }
      Object.assign(this, antes);
      return tela;
    }
    _enquadrar() { if (this.nos.length && this.W > 1) Object.assign(this, this._tudo()); }
    _focal() { return Math.min(this.W, this.H) * 1.25; }
    _proj(x, y, z) {
      x -= this.alvo.x; y -= this.alvo.y; z -= this.alvo.z;
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const d = this.dist - z2;
      if (d <= 0.12) return null;
      const f = this._focal() / d;
      return { x: this.W / 2 + x1 * f, y: this.H / 2 + y2 * f, d, k: (f * 2) / this.span };
    }
    /** Um deslocamento na tela (pixels), convertido para o mundo, no plano do alvo. */
    _telaParaMundo(sx, sy) {
      const f = this._focal() / this.dist;
      sx /= f; sy /= f;
      const cy = Math.cos(this.yaw), sy_ = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const yw = sy * cp, z1 = -sy * sp;
      return { x: sx * cy + z1 * sy_, y: yw, z: -sx * sy_ + z1 * cy };
    }
    mover(sx, sy) {
      const d = this._telaParaMundo(sx, sy);
      this.alvo.x -= d.x; this.alvo.y -= d.y; this.alvo.z -= d.z;
    }
    /** Aproxima (r < 1) ou afasta (r > 1) mantendo parado o ponto da tela (px, py). */
    zoomEm(r, px = this.W / 2, py = this.H / 2) {
      const novo = Math.min(9, Math.max(0.35, this.dist * r));
      r = novo / this.dist;
      const p = this._telaParaMundo(px - this.W / 2, py - this.H / 2);
      const P = { x: this.alvo.x + p.x, y: this.alvo.y + p.y, z: this.alvo.z + p.z };
      this.alvo = { x: P.x + (this.alvo.x - P.x) * r, y: P.y + (this.alvo.y - P.y) * r, z: P.z + (this.alvo.z - P.z) * r };
      this.dist = novo;
    }
    zoom(f) { this._mexeu = true; this.voo = null; this.zoomEm(f); }
    fit() { const t = this._tudo(); this._mexeu = false; this.voar(t.alvo, t.dist, t.yaw, t.pitch); }
    girar() { if (!this.reduz) this.giro = { de: this.yaw, ini: performance.now() }; }
    select(id) { this.sel = id; this._expor(); }
    voar(alvo, dist, yaw = this.yaw, pitch = this.pitch) {
      this.voo = { de: { alvo: { ...this.alvo }, dist: this.dist, yaw: this.yaw, pitch: this.pitch }, para: { alvo, dist, yaw, pitch }, ini: performance.now(), ms: this.reduz ? 1 : 650 };
    }
    focar(id) {
      const n = this.por[id];
      if (!n) return;
      this._mexeu = true;
      this.sel = id;
      this.voar({ x: n.wx + n.dx, y: n.wy + n.dy, z: n.wz + n.dz }, Math.min(this.dist, 1.15));
      this.onSelect(id);
      this._expor();
    }
    soltarFoco() { this.sel = null; this.onSelect(null); this._expor(); }

    // -- passeio: de neurônio em neurônio pela sinapse mais forte ------------------------------------
    alternarPasseio() {
      if (this.passeio) { this.passeio = null; this._expor(); return false; }
      const ini = this.sel && this.por[this.sel] ? this.sel
        : this.nos.slice().sort((a, b) => (this.viz[b.id]?.length || 0) - (this.viz[a.id]?.length || 0))[0]?.id;
      if (!ini) return false;
      this.passeio = { visitados: [ini], prox: performance.now() + 3500 };
      this.focar(ini);
      return true;
    }
    _passo(now) {
      const p = this.passeio;
      if (!p || now < p.prox) return;
      const atual = p.visitados[p.visitados.length - 1];
      const recentes = new Set(p.visitados.slice(-8));
      const cand = this.vizinhos(atual).filter(([id]) => !recentes.has(id) && !this.ocultas.has(this._area(this.por[id])));
      const prox = cand.length ? cand[0][0] : this.vizinhos(atual)[0]?.[0];
      if (!prox) { this.passeio = null; this._expor(); return; }
      p.visitados.push(prox);
      p.prox = now + 3500;
      this.focar(prox);
    }

    // -- interação ------------------------------------------------------------------------------------
    _achar(px, py) {
      let melhor = null, d0 = Infinity;
      for (const n of this.nos) {
        const p = this.P[n.id]; if (!p || this.ocultas.has(this._area(n))) continue;
        const d = Math.hypot(p.x - px, p.y - py), lim = Math.max(22, SOMA * NS * p.k * 1.4);
        if (d < lim && p.d < d0) { d0 = p.d; melhor = n; }
      }
      return melhor;
    }
    _ligar() {
      const cv = this.cv, ptrs = new Map();
      let um = null, dois = null, ultimoToque = { t: 0, id: null, x: 0, y: 0 };
      const parar = () => { this._mexeu = true; this.voo = null; this.inercia = null; this.giro = null; if (this.passeio) { this.passeio = null; this._expor(); } };
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      cv.addEventListener('pointerdown', (e) => {
        const r = cv.getBoundingClientRect();
        ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
        cv.setPointerCapture(e.pointerId);
        parar();
        if (ptrs.size === 1) um = { x: e.clientX, y: e.clientY, ult: { x: e.clientX, y: e.clientY, t: e.timeStamp }, v: { x: 0, y: 0 }, moveu: 0, orbita: e.button === 2 || e.shiftKey };
        if (ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          dois = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
          um = null;
        }
        cv.classList.add('arrastando');
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect();
        if (!ptrs.has(e.pointerId)) {
          if (e.pointerType === 'mouse') { this.hover = this._achar(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = this.hover ? 'pointer' : ''; }
          return;
        }
        ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
        if (dois && ptrs.size >= 2) {
          const [a, b] = [...ptrs.values()];
          const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), ang = Math.atan2(b.y - a.y, b.x - a.x), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          this.zoomEm(dois.d / d, mid.x, mid.y);
          let dAng = ang - dois.ang; if (dAng > Math.PI) dAng -= 2 * Math.PI; if (dAng < -Math.PI) dAng += 2 * Math.PI;
          this.yaw += dAng;
          // os dois dedos juntos: horizontal move, vertical inclina
          this.mover(mid.x - dois.mid.x, 0);
          this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + (mid.y - dois.mid.y) * 0.005));
          dois = { d, ang, mid };
        } else if (um) {
          const dx = e.clientX - um.ult.x, dy = e.clientY - um.ult.y, dt = Math.max(1, e.timeStamp - um.ult.t);
          um.moveu = Math.max(um.moveu, Math.hypot(e.clientX - um.x, e.clientY - um.y));
          if (um.orbita) { this.yaw += dx * 0.006; this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy * 0.005)); }
          else this.mover(dx, dy);
          um.v = { x: dx / dt, y: dy / dt };
          um.ult = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        }
      });
      const solta = (e) => {
        const r = cv.getBoundingClientRect();
        const px = e.clientX - r.left, py = e.clientY - r.top;
        if (um && ptrs.size === 1) {
          if (um.moveu < 8) {
            const n = this._achar(px, py);
            const duplo = n && ultimoToque.id === n.id && e.timeStamp - ultimoToque.t < 350;
            ultimoToque = { t: e.timeStamp, id: n ? n.id : null, x: px, y: py };
            if (duplo) this.focar(n.id);
            else if (n) { this.sel = n.id; this.onSelect(n.id); this._expor(); }
            else if (this.sel) this.soltarFoco();
          } else if (!um.orbita && !this.reduz && Math.hypot(um.v.x, um.v.y) > 0.15) {
            this.inercia = { vx: um.v.x * 16, vy: um.v.y * 16 }; // px por quadro
          }
        }
        ptrs.delete(e.pointerId);
        if (ptrs.size < 2) dois = null;
        if (ptrs.size === 1) { const [p] = [...ptrs.values()]; um = { x: p.x + r.left, y: p.y + r.top, ult: { x: p.x + r.left, y: p.y + r.top, t: e.timeStamp }, v: { x: 0, y: 0 }, moveu: 99 }; }
        if (!ptrs.size) { um = null; cv.classList.remove('arrastando'); }
      };
      cv.addEventListener('pointerup', solta);
      cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); um = null; dois = null; cv.classList.remove('arrastando'); });
      cv.addEventListener('wheel', (e) => {
        e.preventDefault(); parar();
        const r = cv.getBoundingClientRect();
        this.zoomEm(Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
    }
    _sprite(c) {
      const k = c.join(','); this._sprites ||= {};
      if (!this._sprites[k]) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 48;
        const g = cv.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
        gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(1, rgba(c, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 48, 48); this._sprites[k] = cv;
      }
      return this._sprites[k];
    }

    // -- física suave: mola até o layout, atração pelas sinapses fortes, repulsão curta --------------
    _fisica(dt) {
      if (this.reduz) return;
      const max = (40 / this.span) * 2, mola = 3.2, amort = Math.pow(0.04, dt);
      for (const s of this.sin) {
        if (s.forca < 0.35) continue;
        const A = this.por[s.a], B = this.por[s.b];
        const ax = B.wx + B.dx - (A.wx + A.dx), ay = B.wy + B.dy - (A.wy + A.dy);
        const kf = 0.25 * s.forca * dt;
        A.vx += ax * kf; A.vy += ay * kf; B.vx -= ax * kf; B.vy -= ay * kf;
      }
      const lim = (SOMA * 5) / this.span * 2;
      for (let i = 0; i < this.nos.length; i++) {
        const A = this.nos[i];
        for (let j = i + 1; j < this.nos.length; j++) {
          const B = this.nos[j];
          const x = A.wx + A.dx - B.wx - B.dx, y = A.wy + A.dy - B.wy - B.dy;
          if (Math.abs(x) > lim || Math.abs(y) > lim) continue;
          const d = Math.hypot(x, y) || 1e-4;
          if (d < lim) { const f = ((lim - d) / lim) * 0.6 * dt; A.vx += (x / d) * f; A.vy += (y / d) * f; B.vx -= (x / d) * f; B.vy -= (y / d) * f; }
        }
      }
      for (const n of this.nos) {
        n.vx = (n.vx - n.dx * mola * dt) * amort; n.vy = (n.vy - n.dy * mola * dt) * amort; n.vz = (n.vz - n.dz * mola * dt) * amort;
        n.dx += n.vx * dt; n.dy += n.vy * dt; n.dz += n.vz * dt;
        const m = Math.hypot(n.dx, n.dy, n.dz);
        if (m > max) { n.dx *= max / m; n.dy *= max / m; n.dz *= max / m; }
      }
    }

    _quadro(now) {
      if (document.hidden || this.pausado || !this.cv.offsetParent) { this.last = now; return; }
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const t = (now - this.t0) / 1000;
      this.quadros++;
      if (now - this.fpsT > 1000) {
        this.fps = Math.round((this.quadros * 1000) / (now - this.fpsT)); this.quadros = 0; this.fpsT = now;
        const antes = this.leve;
        if (this.fps < 30) this.leve = true; else if (this.fps > 55 && this.quadrosLeves++ > 4) this.leve = false;
        if (!this.leve) this.quadrosLeves = 0;
        if (antes !== this.leve) this._tamanho();
        this._expor();
      }
      // câmera: voo animado, giro de 360°, inércia, passeio
      if (this.voo) {
        const v = this.voo, u = suave(Math.min(1, (now - v.ini) / v.ms));
        const L = (a, b) => a + (b - a) * u;
        this.alvo = { x: L(v.de.alvo.x, v.para.alvo.x), y: L(v.de.alvo.y, v.para.alvo.y), z: L(v.de.alvo.z, v.para.alvo.z) };
        this.dist = L(v.de.dist, v.para.dist); this.yaw = L(v.de.yaw, v.para.yaw); this.pitch = L(v.de.pitch, v.para.pitch);
        if (u >= 1) this.voo = null;
      }
      if (this.giro) { const u = Math.min(1, (now - this.giro.ini) / 6000); this.yaw = this.giro.de + suave(u) * Math.PI * 2; if (u >= 1) this.giro = null; }
      if (this.inercia) {
        this.mover(this.inercia.vx, this.inercia.vy);
        this.inercia.vx *= 0.92; this.inercia.vy *= 0.92;
        if (Math.hypot(this.inercia.vx, this.inercia.vy) < 0.2) this.inercia = null;
      }
      this._passo(now);
      // física a cada dois quadros (com o dobro do passo): o movimento é lento, ninguém nota
      if (!this.debug.semFisica && (this.quadros % 2 === 0)) this._fisica(dt * 2);

      const ctx = this.ctx, dpr = this.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      const foco = this.sel && this.por[this.sel] ? new Set([this.sel, ...this.vizinhos(this.sel).map(([id]) => id)]) : null;
      const visivel = (n) => !this.ocultas.has(this._area(n));
      const alfa = (n) => (foco && !foco.has(n.id) ? 0.15 : 1);
      const P = (this.P = {});
      const vivo = !this.reduz;
      for (const n of this.nos) {
        if (!visivel(n)) continue;
        const f = this._formas[n.id];
        const fl = vivo ? (6 / this.span) * 2 : 0;
        const p = this._proj(n.wx + n.dx + Math.sin(t * 0.5 * f.freq + f.fase) * fl, n.wy + n.dy + Math.cos(t * 0.43 * f.freq + f.fase) * fl, n.wz + n.dz);
        if (p && p.x > -200 && p.x < this.W + 200 && p.y > -200 && p.y < this.H + 200) P[n.id] = p;
      }
      const prof = (p) => Math.max(0.3, Math.min(1, Math.max(2.2, this.dist) / p.d));

      // axônios
      const N = this.leve ? 8 : 14;
      const curvas = [];
      for (const s of this.debug.semAxonio ? [] : this.sin) {
        const A = this.por[s.a], B = this.por[s.b];
        const a = P[s.a], b = P[s.b];
        if (!a || !b) continue;
        const c = this._proj((A.wx + A.dx + B.wx + B.dx) / 2 + s.ox, (A.wy + A.dy + B.wy + B.dy) / 2 + s.oy, (A.wz + A.dz + B.wz + B.dz) / 2 + s.oz);
        if (!c) continue;
        const km = ((a.k + b.k) / 2) * NS;
        const al = Math.min(prof(a), prof(b)) * Math.min(alfa(A), alfa(B));
        const lig = this.sel && (s.a === this.sel || s.b === this.sel);
        const ponto = (u) => [(1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y];
        // para no botão sináptico, antes do corpo de B
        const uFim = Math.max(0.55, 1 - (SOMA * NS * 1.45 * b.k) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)));
        curvas.push({ s, A, B, ponto, uFim, km, al });
        const w0 = Math.max(0.8, (1.2 + 4.2 * s.forca) * km) * (lig ? 1.35 : 1);
        if (this.leve) { // aparelho lento: um traço só, cor sólida, afinando pela largura média
          ctx.strokeStyle = rgba(mix(A.cor, B.cor, 0.4), ((lig ? 0.75 : 0.32) + 0.35 * s.forca) * al);
          ctx.lineWidth = Math.max(0.7, w0 * 0.6);
          const [ex, ey] = ponto(uFim), [mx, my] = ponto(uFim / 2);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(2 * mx - (a.x + ex) / 2, 2 * my - (a.y + ey) / 2, ex, ey); ctx.stroke();
        } else if (s.forca < 0.15) { // fraca: tracejada e fina
          ctx.setLineDash([4, 5]); ctx.lineWidth = Math.max(0.6, w0 * 0.4); ctx.strokeStyle = rgba(A.cor, 0.35 * al);
          ctx.beginPath(); ctx.moveTo(a.x, a.y);
          for (let i = 1; i <= N; i++) { const [x, y] = ponto((i / N) * uFim); ctx.lineTo(x, y); }
          ctx.stroke(); ctx.setLineDash([]);
        } else { // faixa que afina, em gradiente de A para B: um polígono só, um preenchimento só
          const pts = []; for (let i = 0; i <= N; i++) pts.push(ponto((i / N) * uFim));
          const esq = [], dir = [];
          for (let i = 0; i <= N; i++) {
            const [x0, y0] = pts[Math.max(0, i - 1)], [x1, y1] = pts[Math.min(N, i + 1)];
            const nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1, h = (w0 * (1 - 0.65 * (i / N))) / 2;
            esq.push([pts[i][0] + (nx / L) * h, pts[i][1] + (ny / L) * h]); dir.push([pts[i][0] - (nx / L) * h, pts[i][1] - (ny / L) * h]);
          }
          const gr = ctx.createLinearGradient(a.x, a.y, pts[N][0], pts[N][1]);
          const opa = ((lig ? 0.75 : 0.32) + 0.35 * s.forca) * al;
          gr.addColorStop(0, rgba(A.cor, opa)); gr.addColorStop(1, rgba(B.cor, opa));
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.moveTo(esq[0][0], esq[0][1]);
          for (let i = 1; i <= N; i++) ctx.lineTo(esq[i][0], esq[i][1]);
          for (let i = N; i >= 0; i--) ctx.lineTo(dir[i][0], dir[i][1]);
          ctx.closePath(); ctx.fill();
          if (s.forca >= 0.5 && !this.leve && !this.debug.semMielina) { // mielina: cápsulas claras com nós de Ranvier (um traço tracejado)
            const [m0x, m0y] = ponto(0.14), comp = Math.hypot(pts[N][0] - a.x, pts[N][1] - a.y);
            const passo = Math.max(6, comp * 0.12);
            ctx.setLineDash([passo * 0.62, passo * 0.38]); ctx.lineCap = 'round';
            ctx.strokeStyle = rgba(mix(mix(A.cor, B.cor, 0.5), [255, 255, 255], 0.55), 0.38 * al);
            ctx.lineWidth = w0 * 0.75 * 1.55;
            ctx.beginPath(); ctx.moveTo(m0x, m0y);
            for (let i = 1; i <= 10; i++) { const [x, y] = ponto(0.14 + (i / 10) * (uFim - 0.26)); ctx.lineTo(x, y); }
            ctx.stroke(); ctx.setLineDash([]);
          }
        }
        // botão sináptico, fenda e receptor na membrana de B
        if (this.debug.semBotao) continue;
        const [bx, by] = ponto(uFim), [qx, qy] = ponto(uFim - 0.04);
        const rb = Math.max(1.4, (2.4 + 3 * s.forca) * km * 0.75);
        ctx.fillStyle = rgba(mix(A.cor, B.cor, 0.85), (0.6 + 0.35 * s.forca) * al);
        ctx.beginPath(); ctx.arc(bx, by, rb, 0, Math.PI * 2); ctx.fill();
        if (rb > 2.2) {
          const ang = Math.atan2(by - qy, bx - qx), fenda = rb * 0.9;
          ctx.strokeStyle = rgba(B.cor, 0.8 * al); ctx.lineWidth = Math.max(1, rb * 0.45);
          ctx.beginPath(); ctx.arc(bx + Math.cos(ang) * (rb + fenda), by + Math.sin(ang) * (rb + fenda), rb * 1.25, ang + Math.PI - 0.9, ang + Math.PI + 0.9); ctx.stroke();
        }
      }
      // pulsos de luz: k por período; ao chegar, a célula de destino acende
      ctx.globalCompositeOperation = 'lighter';
      const vel = this.reduz ? 0.35 : 1;
      const brancos = new Path2D();
      for (const { s, A, B, ponto, uFim, km, al } of this.debug.semPulsos ? [] : curvas) {
        const mielina = s.forca >= 0.5;
        const r = Math.max(1.6, 3 * km);
        const cor = mix(A.cor, B.cor, 0.5);
        const rastro = new Path2D();
        for (let j = 0; j < s.k; j++) {
          let u = ((t * vel) / PERIODO + s.fase + j / s.k) % 1;
          if (s.ult[j] !== undefined && u < s.ult[j]) B.disparo = now; // o pulso chegou
          s.ult[j] = u;
          if (mielina) { const seg = 9, q = u * seg; u = (Math.floor(q) + Math.pow(q % 1, 2.4)) / seg; } // salta de nó em nó
          const [x, y] = ponto(u * uFim);
          ctx.drawImage(this._sprite(cor), x - r * 4, y - r * 4, r * 8, r * 8);
          brancos.moveTo(x + r * 0.55, y); brancos.arc(x, y, r * 0.55, 0, Math.PI * 2);
          if (!this.leve) for (let q = 1; q < 5; q++) {
            const uq = (u - q * 0.014) * uFim;
            if (uq < 0) break;
            const [xq, yq] = ponto(uq), rq = r * (0.5 - q * 0.07);
            rastro.moveTo(xq + rq, yq); rastro.arc(xq, yq, rq, 0, Math.PI * 2);
          }
        }
        ctx.fillStyle = rgba(cor, 0.4 * al); ctx.fill(rastro);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(brancos);
      ctx.globalCompositeOperation = 'source-over';

      // células, do fundo para a frente, com nível de detalhe pela distância
      const rotulos = [];
      const ord = this.nos.filter((n) => P[n.id]).sort((x, y) => P[y.id].d - P[x.id].d);
      for (const n of this.debug.semCelulas ? [] : ord) {
        const p = P[n.id], f = this._formas[n.id];
        const resp = vivo ? 1 + 0.03 * Math.sin(t * 1.3 * f.freq + f.fase) : 1;
        const nasc = Math.min(1, (now - n.nasceu) / 900);
        const principal = this.principais.has(n.id);
        const k = Math.max(p.k * NS, principal ? 7 / SOMA : 0) * resp * (0.2 + 0.8 * suave(nasc));
        const al = prof(p) * alfa(n) * (0.3 + 0.7 * nasc);
        const raio = SOMA * k;
        const fogo = Math.max(0, 1 - (now - n.disparo) / 400);
        const sel = n.id === this.sel, hov = this.hover && this.hover.id === n.id;
        ctx.globalAlpha = al;
        if (raio < 3) { // longe: ponto de luz
          ctx.drawImage(this._sprite(n.cor), p.x - 6, p.y - 6, 12, 12);
          ctx.fillStyle = rgba(n.cor, 0.95); ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          continue;
        }
        ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * p.x, dpr * p.y);
        if (n.kind === 'adr' || sel || fogo > 0) {
          const g = SOMA * (3 + fogo * 1.5);
          ctx.globalAlpha = al * (n.kind === 'adr' || sel ? 1 : fogo);
          ctx.drawImage(this._sprite(n.cor), -g, -g, g * 2, g * 2);
          ctx.globalAlpha = al;
        }
        if (raio >= 10) { // dendritos (balançando de leve)
          ctx.save();
          if (vivo) ctx.rotate(0.04 * Math.sin(t * 0.9 * f.freq + f.fase));
          ctx.setLineDash(n.hipotese ? [4, 4] : []);
          ctx.strokeStyle = rgba(n.cor, 0.75); ctx.lineWidth = Math.max(1 / k, 2.2); ctx.stroke(f.dend);
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.fillStyle = rgba(mix(n.cor, [255, 255, 255], fogo * 0.5), sel || hov ? 0.6 : 0.32 + fogo * 0.4); ctx.fill(f.soma);
        ctx.strokeStyle = sel ? '#fff' : rgba(n.cor, 0.95); ctx.lineWidth = Math.max(1 / k, sel ? 3 : 2); ctx.stroke(f.soma);
        ctx.fillStyle = rgba(n.kind === 'adr' ? [60, 40, 0] : [12, 17, 27], 0.85); ctx.beginPath(); ctx.arc(0, 0, f.nucleo, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(n.cor, 0.9); ctx.beginPath(); ctx.arc(0, 0, f.nucleo * 0.45, 0, Math.PI * 2); ctx.fill();
        if (raio >= 18) { // anéis: composição Python/IA e vida que resta
          const r1 = SOMA * 1.55, py = Math.max(0, Math.min(1, n.py ?? 0.5));
          ctx.lineWidth = 2.6; ctx.lineCap = 'round';
          ctx.strokeStyle = rgba(PY, 0.9); ctx.beginPath(); ctx.arc(0, 0, r1, -Math.PI / 2, -Math.PI / 2 + py * Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = rgba(IA, 0.9); ctx.beginPath(); ctx.arc(0, 0, r1, -Math.PI / 2 + py * Math.PI * 2, Math.PI * 1.5); ctx.stroke();
          if (n.kind === 'adr') {
            ctx.strokeStyle = rgba(ADR, 0.95); ctx.lineWidth = 1.6;
            for (const rr of [r1 + 4, r1 + 7.5]) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke(); }
          } else if (n.expira && n.criado) {
            const agoraCer = window.__agoraCerebro ? window.__agoraCerebro() : Date.now() / 1000;
            const resta = Math.max(0, Math.min(1, (n.expira - agoraCer) / Math.max(1, n.expira - n.criado)));
            ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(0, 0, r1 + 5, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = rgba(resta < 0.15 ? [255, 120, 110] : [230, 236, 245], 0.85);
            ctx.beginPath(); ctx.arc(0, 0, r1 + 5, -Math.PI / 2, -Math.PI / 2 + resta * Math.PI * 2); ctx.stroke();
          }
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        if (raio >= 10 || principal) rotulos.push({ n, p, k, al, pri: (principal ? 1 : 0) + (sel ? 4 : 0) + (n.kind === 'adr' ? 2 : 0) + (foco && foco.has(n.id) ? 2 : 0) + 1 / p.d });
      }
      // nomes sem sobreposição: o mais importante (e o mais perto) reserva o lugar primeiro
      const ocup = [];
      rotulos.sort((x, y) => y.pri - x.pri);
      for (const { n, p, k, al } of this.debug.semRotulos ? [] : rotulos) {
        const fs = Math.round(Math.min(15, Math.max(11, 13 * k * 1.2)));
        ctx.font = `600 ${fs}px 'Segoe UI', system-ui, sans-serif`;
        this._larg ||= new Map();
        const nome = n.id === this.sel || n.titulo.length <= 34 ? n.titulo : `${n.titulo.slice(0, 32).trim()}…`;
        const ch = fs + '|' + nome;
        if (!this._larg.has(ch)) this._larg.set(ch, ctx.measureText(nome).width);
        const w = this._larg.get(ch) + 8, h = fs + 19;
        const x = p.x - w / 2, y = p.y + SOMA * 2.3 * k;
        if (ocup.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y)) continue;
        ocup.push({ x, y, w, h });
        ctx.globalAlpha = al < 0.2 ? 0.35 : 1; // só esmaece quem está fora da seleção
        ctx.fillStyle = 'rgba(12,17,27,0.72)'; ctx.fillRect(x, y - 2, w, h);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(nome, p.x, y);
        ctx.font = '11px monospace'; ctx.fillStyle = rgba(n.cor, 1);
        ctx.fillText(n.kind === 'adr' ? 'ADR · IMUTÁVEL' : String(n.area).toUpperCase(), p.x, y + fs + 3);
        ctx.globalAlpha = 1;
      }
      // quem morreu encolhe e esmaece
      this.saindo = this.saindo.filter((n) => now - n.morreu < 1000);
      for (const n of this.saindo) {
        const p = this._proj(n.wx + n.dx, n.wy + n.dy, n.wz + n.dz); if (!p) continue;
        const u = (now - n.morreu) / 1000, k = p.k * NS * (1 - u), f = this._formas[n.id];
        if (!f || k <= 0) continue;
        ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * p.x, dpr * p.y);
        ctx.globalAlpha = 1 - u; ctx.strokeStyle = rgba(n.cor, 0.8); ctx.lineWidth = 2; ctx.stroke(f.soma);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
      }
    }
  }

  window.Neuronios = Neuronios;
  window.Neuronios.pulsos = pulsos;
})();
