{
  const COR = { s1: 'var(--s1)', s2: 'var(--s2)', s3: 'var(--s3)', falha: 'var(--falha)' };
  const NUM = new Intl.NumberFormat('pt-BR');
  const n = (v) => NUM.format(Math.round(v || 0));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const dica = $('dica');
  let DADOS = null;
  let DIAS = 30;

  function diaCurto(iso) {
    const [, m, d] = iso.split('-');
    return d + '/' + m;
  }

  function periodo() {
    // dias do calendário até o último registrado; o dia sem registro aparece vazio, e não some da conta
    const todos = Object.keys(DADOS.dias).sort();
    if (!todos.length) return [];
    const dias = [];
    const d = new Date(todos[todos.length - 1] + 'T00:00:00Z');
    for (let i = 0; i < DIAS; i++, d.setUTCDate(d.getUTCDate() - 1)) {
      const dia = d.toISOString().slice(0, 10);
      if (dia < todos[0]) break;
      dias.unshift(dia);
    }
    return dias;
  }

  const doDia = (d) => DADOS.dias[d] || {};

  function escala(max) {
    if (max <= 0) return [0, 1];
    const passo = Math.pow(10, Math.floor(Math.log10(max)));
    const topo = Math.ceil(max / passo) * passo;
    return [0, topo];
  }

  function mostrarDica(ev, html) {
    dica.innerHTML = html;
    dica.hidden = false;
    const x = Math.min(ev.clientX + 14, window.innerWidth - dica.offsetWidth - 8);
    const y = Math.max(8, ev.clientY - dica.offsetHeight - 12);
    dica.style.left = x + 'px';
    dica.style.top = y + 'px';
  }
  function esconderDica() { dica.hidden = true; }

  // séries: [{nome, cor, valores: [..por dia..]}]; empilhar=true → colunas empilhadas; false → agrupadas
  function colunas(id, dias, series, empilhar) {
    const el = $(id);
    const totais = dias.map((_, i) => empilhar ? series.reduce((a, s) => a + s.valores[i], 0) : Math.max(...series.map((s) => s.valores[i])));
    const max = Math.max(0, ...totais);
    if (!dias.length || max === 0) {
      el.innerHTML = '<div class="vazio">Ainda sem dados no período.</div>';
      return;
    }
    const [, topo] = escala(max);
    const marcas = [0, .5, 1].map((f) => topo * f);
    const eixoY = '<div class="eixo-y">' + marcas.map((v) => `<span style="bottom:${(v / topo) * 100}%">${n(v)}</span>`).join('') + '</div>';
    const grade = marcas.slice(1).map((v) => `<div class="linha-grade" style="bottom:${(v / topo) * 100}%"></div>`).join('');
    const cols = dias.map((d, i) => {
      if (empilhar) {
        const segs = series.slice().reverse().map((s) => s.valores[i] > 0
          ? `<div class="seg" style="height:${(s.valores[i] / topo) * 100}%;background:${s.cor}"></div>` : '').join('');
        return `<div class="dia" data-i="${i}">${segs}</div>`;
      }
      const segs = series.map((s) => `<div class="seg" style="height:${(s.valores[i] / topo) * 100}%;background:${s.cor}"></div>`).join('');
      return `<div class="grupo" data-i="${i}">${segs}</div>`;
    }).join('');
    const rotulos = dias.length > 1 ? [dias[0], dias[Math.floor((dias.length - 1) / 2)], dias[dias.length - 1]] : dias;
    el.innerHTML = eixoY + `<div class="area">${grade}<div class="colunas">${cols}</div></div>`
      + `<div class="eixo-x">${[...new Set(rotulos)].map((d) => `<span>${diaCurto(d)}</span>`).join('')}</div>`;
    el.querySelectorAll('[data-i]').forEach((c) => {
      const i = +c.dataset.i;
      const html = `<b>${diaCurto(dias[i])}${DADOS.dias[dias[i]] ? '' : ': sem registro'}</b>` + series.map((s) => `<div class="l"><span><i style="background:${s.cor}"></i>${esc(s.nome)}</span><span>${n(s.valores[i])}</span></div>`).join('')
        + (empilhar && series.length > 1 ? `<div class="l"><span>Total</span><span>${n(totais[i])}</span></div>` : '');
      c.addEventListener('pointerdown', (ev) => mostrarDica(ev, html)); // no toque não há passagem de mouse
      c.addEventListener('mousemove', (ev) => mostrarDica(ev, html));
      c.addEventListener('mouseleave', esconderDica);
    });
  }

  function legenda(id, series) {
    $(id).innerHTML = series.length > 1 ? series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.nome)}</span>`).join('') : '';
  }

  function tabela(id, dias, series) {
    const cab = '<tr><th>Dia</th>' + series.map((s) => `<th>${esc(s.nome)}</th>`).join('') + '</tr>';
    const linhas = dias.slice().reverse().map((d) => {
      const i = dias.indexOf(d);
      return `<tr><td>${diaCurto(d)}${DADOS.dias[d] ? '' : ' (sem registro)'}</td>` + series.map((s) => `<td>${n(s.valores[i])}</td>`).join('') + '</tr>';
    }).join('');
    $(id).innerHTML = `<div class="rolar"><table class="tabela">${cab}${linhas}</table></div>`;
  }

  function barrasH(id, itens) {
    if (!itens || !itens.length) {
      $(id).innerHTML = '<div class="vazio">Ainda sem dados.</div>';
      return;
    }
    const max = Math.max(...itens.map((x) => x.views), 1);
    $(id).innerHTML = itens.map((x) => `<div class="bh" title="${esc(x.nome)}: ${n(x.views)} views em ${x.videos} vídeo(s)">
      <span class="nome">${esc(x.nome)}</span>
      <span class="trilho"><span class="barra-h" style="width:${(x.views / max) * 100}%"></span></span>
      <span class="num">${n(x.views)} · ${x.videos} vídeo${x.videos === 1 ? '' : 's'}</span></div>`).join('');
  }

  function tiles(dias) {
    const d = dias.map(doDia);
    const soma = (f) => d.reduce((a, x) => a + f(x), 0);
    const pub = soma((x) => Object.values(x.publicados || {}).reduce((a, b) => a + b, 0));
    const links = soma((x) => (x.afiliados || {}).links || 0);
    const envios = soma((x) => Object.values((x.afiliados || {}).envios || {}).reduce((a, b) => a + b, 0));
    const ex = soma((x) => Object.values(x.workflows || {}).reduce((a, w) => a + w.execucoes, 0));
    const fa = soma((x) => Object.values(x.workflows || {}).reduce((a, w) => a + w.falhas + w.paradas, 0));
    const ganhas = (DADOS.views.por_dia || []).filter((x) => dias.includes(x.dia)).reduce((a, x) => a + x.views_ganhas, 0);
    const t = [
      ['Vídeos publicados', n(pub), 'YouTube, todos os canais'],
      ['Views ganhas', n(ganhas), 'canal de tecnologia no período'],
      ['Views acumuladas', n(DADOS.views.views_total), `${n(DADOS.views.videos)} vídeos acompanhados`],
      ['Links de afiliado', n(links), 'gerados para pedidos'],
      ['Envios aos grupos', n(envios), 'WhatsApp e Instagram'],
      ['Execuções', n(ex), ex ? `${(100 * fa / ex).toFixed(1).replace('.', ',')}% falharam ou pararam` : 'no período'],
    ];
    $('tiles').innerHTML = t.map(([r, v, s]) => `<div class="tile"><div class="rotulo">${r}</div><div class="valor">${v}</div><div class="sub">${s}</div></div>`).join('');
  }

  function workflows(dias) {
    const g = {};
    dias.forEach((d) => Object.entries(doDia(d).workflows || {}).forEach(([k, w]) => {
      const x = g[k] || (g[k] = { execucoes: 0, ok: 0, falhas: 0, paradas: 0, dur: [] });
      x.execucoes += w.execucoes; x.ok += w.ok; x.falhas += w.falhas; x.paradas += w.paradas;
      if (w.duracao_mediana_s != null) x.dur.push(w.duracao_mediana_s);
    }));
    const lin = Object.entries(g).sort((a, b) => b[1].execucoes - a[1].execucoes).slice(0, 25).map(([k, x]) => {
      const taxa = x.execucoes ? 100 * x.ok / x.execucoes : 0;
      const dur = x.dur.length ? x.dur.sort((a, b) => a - b)[Math.floor(x.dur.length / 2)] : null;
      return `<tr><td>${esc(k)}</td><td>${n(x.execucoes)}</td><td class="${taxa < 90 ? 'ruim' : ''}">${taxa.toFixed(0)}%</td><td>${n(x.falhas)}</td><td>${n(x.paradas)}</td><td>${dur == null ? '—' : dur < 60 ? dur.toFixed(0) + ' s' : (dur / 60).toFixed(1).replace('.', ',') + ' min'}</td></tr>`;
    }).join('');
    $('t-workflows').innerHTML = '<tr><th>Workflow</th><th>Execuções</th><th>Sucesso</th><th>Falhas</th><th>Paradas</th><th>Duração típica</th></tr>' + (lin || '<tr><td colspan="6">Ainda sem dados.</td></tr>');
  }

  function desenhar() {
    const dias = periodo();
    tiles(dias);
    const v = (f) => dias.map((d) => f(doDia(d)) || 0);

    const sVideos = [
      { nome: 'Tecnologia', cor: COR.s1, valores: v((x) => (x.publicados || {}).tecnologia) },
      { nome: 'Games', cor: COR.s2, valores: v((x) => (x.publicados || {}).games) },
    ];
    legenda('leg-videos', sVideos); colunas('g-videos', dias, sVideos, true); tabela('t-videos', dias, sVideos);

    const porDia = Object.fromEntries((DADOS.views.por_dia || []).map((x) => [x.dia, x.views_ganhas]));
    const sViews = [{ nome: 'Views ganhas', cor: COR.s1, valores: dias.map((d) => porDia[d] || 0) }];
    colunas('g-views', dias, sViews, false); tabela('t-views', dias, sViews);

    barrasH('g-termos', DADOS.views.por_termo);
    barrasH('g-canais', DADOS.views.por_canal_origem);

    const sAf = [
      { nome: 'Links gerados', cor: COR.s1, valores: v((x) => (x.afiliados || {}).links) },
      { nome: 'Envios WhatsApp', cor: COR.s2, valores: v((x) => ((x.afiliados || {}).envios || {}).whatsapp) },
      { nome: 'Envios Instagram', cor: COR.s3, valores: v((x) => ((x.afiliados || {}).envios || {}).instagram) },
    ];
    legenda('leg-afiliados', sAf); colunas('g-afiliados', dias, sAf, false); tabela('t-afiliados', dias, sAf);

    const tot = (x, campo) => Object.values(x.workflows || {}).reduce((a, w) => a + (w[campo] || 0), 0);
    const sEx = [
      { nome: 'Deram certo', cor: COR.s2, valores: v((x) => tot(x, 'ok')) },
      { nome: 'Falharam ou pararam', cor: COR.falha, valores: v((x) => tot(x, 'falhas') + tot(x, 'paradas')) },
    ];
    legenda('leg-execucoes', sEx); colunas('g-execucoes', dias, sEx, true); tabela('t-execucoes', dias, sEx);

    workflows(dias);
  }

  const menu = $('menu');
  function abrirMenu(abrir) {
    $('navegacao').classList.toggle('aberta', abrir);
    menu.setAttribute('aria-expanded', String(abrir));
  }
  menu.addEventListener('click', () => abrirMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { abrirMenu(false); menu.focus(); }
  });
  document.addEventListener('scroll', esconderDica, { passive: true });

  document.querySelectorAll('.filtro button').forEach((b) => b.addEventListener('click', () => {
    DIAS = +b.dataset.dias;
    document.querySelectorAll('.filtro button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (DADOS) desenhar();
  }));

  fetch('dados.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
    DADOS = d;
    const quando = new Date(d.atualizado_em);
    const todos = Object.keys(d.dias).sort();
    $('atualizado').textContent = `Atualizado em ${quando.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, com dados até ${todos.length ? diaCurto(todos[todos.length - 1]) : '—'}.`;
    $('fontes').textContent = 'Fontes: ' + (d.fontes || []).join('; ') + '. Atualiza uma vez por dia, às 04:30.';
    desenhar();
  }).catch(() => { $('atualizado').textContent = 'Não foi possível carregar as métricas agora.'; });
}
