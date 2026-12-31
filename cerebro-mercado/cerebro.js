/* THE BRAIN no GitHub Pages: tudo vem do diário (dados/indice.json e dados/<cérebro>/<dia>.jsonl). */
(() => {
  'use strict';

  const DIAS_CARREGADOS = 10;
  const ATUALIZAR_MS = 10_000; // recarrega o diário a cada 10 s (o GitHub Pages é estático: sem SSE)
  const AREA = {
    trabalho: 'Trabalho', estudos: 'Estudos', hobby: 'Hobby', dia: 'Dia', sono: 'Sonho', chat: 'Conversa', voce: 'Você', conhecimento: 'Conhecimento',
  };
  const TURNO = { mercado: 'mercado', lovable: 'Lovable', projetos: 'projetos' }; // o assunto de cada turno de trabalho
  // [título, sobretítulo, descrição]
  const VISTA = {
    agora: ['THE BRAIN', 'Visão geral', 'Atividade, identidade e memória de um cérebro artificial que vive no meu PC.'],
    cerebro: ['Grafo neural', 'Grafo neural', 'Neurônios, sinapses e áreas cognitivas.'],
    ciclo: ['Ciclo circadiano', 'Ciclo circadiano', 'Trabalho, estudos, hobby, sono e sonhos.'],
    adrs: ['Memórias e ADRs', 'Memórias', 'Memória viva, poda e decisões permanentes (ADRs, que nunca mais morrem).'],
    pesquisa: ['Pesquisa', 'Pesquisa', 'O que o cérebro foi buscar: workflows, dúvidas e propostas.'],
  };
  const ATALHO = { sonhos: 'banda-sonhos', diario: 'banda-diario' }; // endereços que são uma parte do ciclo
  const PASSO = 8; // quantos itens cada lista mostra de cada vez
  const FASE = { leve: 'sono leve', rem: 'sono REM', 'rem-fim': 'sono REM', profundo: 'sono profundo', 'profundo-fim': 'sono profundo' };

  const S = { idx: null, arquivos: {}, cab: null, retrato: null, textos: {}, sel: null, dia: null, vista: 'agora', bruto: {}, mais: {}, noite: null, bloco: null, memoria: null };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cor = (area) => `var(--${AREA[area] ? area : 'voce'})`;
  const icone = (nome) => `<svg class="i" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
  const pct = (x) => `${Math.round((x || 0) * 100)}%`;

  // -- tempo do cérebro ---------------------------------------------------------------------------
  const tz = () => (S.cab && S.cab.tz) || 'America/Sao_Paulo';
  function agoraCerebro() {
    const r = S.cab && S.cab.relogio;
    if (!r) return Date.now() / 1000;
    return r.cer0 + (Date.now() / 1000 - r.real0) * r.vel;
  }
  function partes(epoch) {
    const p = {};
    for (const x of new Intl.DateTimeFormat('pt-BR', { timeZone: tz(), hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(epoch * 1000))) p[x.type] = x.value;
    const hora = p.hour === '24' ? '00' : p.hour;
    return { data: `${p.year}-${p.month}-${p.day}`, hora: `${hora}:${p.minute}`, minuto: Number(hora) * 60 + Number(p.minute) };
  }
  const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
  function duracao(seg) {
    seg = Math.max(0, Math.round(seg));
    if (seg < 3600) return `${Math.max(1, Math.round(seg / 60))} min`;
    if (seg < 86400) return `${Math.floor(seg / 3600)} h ${String(Math.round((seg % 3600) / 60)).padStart(2, '0')}`;
    return `${(seg / 86400).toFixed(1).replace('.', ',')} dias`;
  }
  const dataBR = (iso) => iso.split('-').reverse().join('/');

  // -- carregar o diário ------------------------------------------------------------------------
  async function buscar(caminho) {
    const r = await fetch(`dados/${caminho}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${caminho}: ${r.status}`);
    return r.text();
  }
  function ler(texto) {
    const out = [];
    for (const l of texto.split('\n')) {
      if (!l.trim()) continue;
      try { out.push(JSON.parse(l)); } catch { /* linha ainda sendo escrita */ }
    }
    return out;
  }
  async function carregar(tudo) {
    const texto = await buscar('indice.json');
    const idx = JSON.parse(texto);
    let mudou = S.bruto.indice !== texto;
    if (!S.idx || S.idx.atual !== idx.atual) { S.arquivos = {}; S.bruto = {}; }
    S.idx = idx;
    S.bruto.indice = texto;
    const dias = idx.dias.slice(-DIAS_CARREGADOS);
    const pedir = dias.filter((d, k) => tudo || !S.arquivos[d] || k >= dias.length - 2);
    await Promise.all(pedir.map(async (d) => {
      const t = await buscar(`${idx.atual}/${d}.jsonl`);
      if (S.bruto[d] === t) return;
      S.bruto[d] = t; S.arquivos[d] = ler(t); mudou = true;
    }));
    for (const d of Object.keys(S.arquivos)) if (!dias.includes(d)) { delete S.arquivos[d]; delete S.bruto[d]; }
    if (mudou) montar(); // sem novidade não redesenha: poupa o celular e não tira o foco de quem está lendo
  }
  function todas() {
    return Object.keys(S.arquivos).sort().flatMap((d) => S.arquivos[d].map((l) => ({ ...l, _arq: d })));
  }
  function montar() {
    S.cab = null; S.retrato = null; S.textos = {};
    S.noites = []; S.sonhos = {}; S.adrs = []; S.sono = null; S.ultimo = 0;
    for (const l of todas()) {
      S.ultimo = Math.max(S.ultimo, l.em || 0);
      if (l.t === 'cerebro') S.cab = l;
      else if (l.t === 'retrato') { S.retrato = l; S.sono = { ...l.sono, em: l.em }; }
      else if (l.t === 'pulso') S.sono = { ...l.sono, em: l.em };
      else if (l.t === 'nasceu') S.textos[l.id] = l;
      else if (l.t === 'adr') S.adrs.push(l);
      else if (l.t === 'noite') S.noites.push(l);
      else if (l.t === 'sono') S.sono = { dormindo: !['acordado'].includes(l.fase), fase: l.fase, noite: l.noite, em: l.em };
      else if (l.t === 'sonho') (S.sonhos[l.noite] ||= []).push(l);
    }
    if (!S.dia || !S.arquivos[S.dia]) S.dia = Object.keys(S.arquivos).sort().pop();
    desenhar();
  }
  const ultimoDia = () => Object.keys(S.arquivos).sort().pop();
  const doUltimoDia = (t) => (S.arquivos[ultimoDia()] || []).filter((l) => l.t === t);

  // listas compridas: mostra os primeiros e um botão "Ver mais"
  const mostrados = (id) => S.mais[id] || PASSO;
  function lista(id, itens, vazio) {
    const n = mostrados(id), resta = itens.length - n;
    $(id).innerHTML = itens.length ? itens.slice(0, n).join('') : vazio;
    $(`mais-${id}`).innerHTML = resta > 0
      ? `<button type="button" class="botao" data-mais="${id}" aria-controls="${id}">Ver mais ${Math.min(PASSO, resta)} <small>(faltam ${resta})</small></button>` : '';
  }

  // -- topo -----------------------------------------------------------------------------------------
  function topo() {
    const d = S.cab && S.cab.def;
    if (!d) return;
    const [titulo, sobre, desc] = VISTA[S.vista];
    $('titulo').textContent = titulo;
    $('sobretitulo').textContent = `${sobre} / Cérebro de ${d.nome}`;
    $('subtitulo').textContent = desc;
    $('marca-nome').textContent = `CÉREBRO DE ${d.nome.toUpperCase()}`;
    document.title = `${titulo} · Cérebro de ${d.nome} | TechEcode`;
    $('fase').hidden = false;
    $('fase').textContent = `DIA ${S.retrato ? S.retrato.dia : S.cab.dia ?? '–'}`;
    const nasceu = d.criado_em ? new Date(d.criado_em).toLocaleDateString('pt-BR', { timeZone: tz() }) : '';
    $('areas').innerHTML = ['trabalho', 'estudos', 'hobby'].map((k) => `<li style="--c:${cor(k)}"><span class="selo">${AREA[k].toUpperCase()}</span><p>${esc(d.areas[k])}</p></li>`).join('');
    const u = partes(S.ultimo), atraso = agoraCerebro() - S.ultimo, parado = atraso >= 100 * 60;
    // a segunda parte some no celular, para a faixa caber em uma linha
    $('aviso').innerHTML = parado ? `DIÁRIO PARADO DESDE ${dataBR(u.data)} ÀS ${u.hora}<span> · O PC DO CÉREBRO PODE ESTAR DESLIGADO</span>`
      : 'DIÁRIO PÚBLICO DE UM CÉREBRO ARTIFICIAL<span> · CÓPIA DO QUE ELE ESCREVE NO MEU PC</span>';
    $('ligacao').hidden = false;
    $('ligacao').classList.toggle('parado', parado);
    $('ligacao-texto').textContent = parado ? `Sem notícias há ${duracao(atraso)}` : `Diário em dia · ${u.hora}`;
    const { dormindo, seg } = estadoAgora(), orc = S.cab.orcamento;
    $('estado-geral').innerHTML = [
      ['Diário', parado ? `Parado há ${duracao(atraso)}` : 'Em dia'],
      ['Cérebro', `${dormindo || (seg && seg.tipo === 'sono') ? 'Dormindo' : 'Acordado'} · nasceu em ${nasceu}`],
      ['Última linha', `${u.hora} de ${dataBR(u.data)}`],
      ['Limite de chamadas de IA', orc ? `${orc.chamadas_dia} por dia · ${orc.chamadas_sono} no sono` : 'não informado'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const r = S.retrato || { neuronios: [], sinapses: [] };
    $('mod-cerebro').textContent = `${r.neuronios.length} neurônios · ${r.sinapses.length} sinapses`;
    $('mod-ciclo').textContent = `${((S.cab && S.cab.segmentos) || []).length} blocos por dia`;
    $('mod-diario').textContent = `${Object.keys(S.arquivos).length} dias`;
    $('mod-sonhos').textContent = `${S.noites.length} noites`;
    $('mod-adrs').textContent = `${r.adrs || 0} ADRs`;
    $('mod-pesquisa').textContent = `${todas().filter((l) => l.t === 'reflexao' && l.pesquisa).length} pesquisas na web`;
    // escolhas do topo
    const pasta = location.pathname.includes('cerebro-mercado') ? '../cerebro-mercado/' : '../cerebro/';
    for (const o of $('sel-cerebro').options) o.selected = o.value === pasta;
    const dias = Object.keys(S.arquivos).sort().reverse();
    if ($('sel-dia').options.length !== dias.length || $('sel-dia').options[0].value !== dias[0]) $('sel-dia').innerHTML = dias.map((x) => `<option value="${x}">${dataBR(x)}</option>`).join('');
    $('sel-dia').value = S.dia;
  }

  // -- ciclo circadiano -------------------------------------------------------------------------
  function corSeg(s) {
    if (s.tipo === 'sono') return 'var(--sono)';
    if (s.tipo === 'acordar') return 'var(--dia)';
    if (s.tipo === 'livre') return 'var(--sono)';
    if (s.tipo === 'foco') return cor(s.area);
    return cor(s.area); // pausa: hobby dentro do bloco da área
  }
  function rotulo(s) {
    const area = s.area === 'trabalho' ? (TURNO[s.assunto] || 'trabalho') : 'estudos';
    return {
      sono: 'Dormindo', acordar: 'Acordando: o que vou fazer hoje?', livre: 'Tempo livre',
      foco: s.area === 'hobby' ? `Treinando (hobby) · parte ${s.n}/${s.total}` : `${s.area === 'trabalho' ? (TURNO[s.assunto] ? `Trabalhando em ${TURNO[s.assunto]}` : 'Trabalhando') : 'Estudando'} · foco ${s.n}/${s.total}`,
      pausa: `Pausa do ${area}: hobby`, longa: `Pausa longa do ${area}: hobby`,
    }[s.tipo] || s.tipo;
  }
  function arco(r1, r2, a0, a1) {
    const p = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
    const g = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(r2, a0)} A${r2} ${r2} 0 ${g} 1 ${p(r2, a1)} L${p(r1, a1)} A${r1} ${r1} 0 ${g} 0 ${p(r1, a0)} Z`;
  }
  const ang = (min) => (min / 1440) * 2 * Math.PI - Math.PI / 2;
  function estadoAgora() {
    const t = agoraCerebro();
    const p = partes(t);
    const segs = (S.cab && S.cab.segmentos) || [];
    const seg = segs.find((s) => s.ini <= p.minuto && p.minuto < s.fim) || segs[segs.length - 1];
    const dormindo = S.sono && S.sono.dormindo;
    return { t, p, segs, seg, dormindo };
  }
  function anel() {
    const { p, segs, seg, dormindo } = estadoAgora();
    const ponto = (r, a) => [(r * Math.cos(a)).toFixed(1), (r * Math.sin(a)).toFixed(1)];
    let h = '<circle class="orbita" r="235"/><circle class="orbita dentro" r="164"/>';
    for (const s of segs) {
      const a0 = ang(s.ini), a1 = ang(s.fim);
      if (a1 <= a0) continue;
      const atual = s === seg;
      h += `<path class="seg${atual ? ' atual' : ''}${S.vista === 'ciclo' && s.id === S.bloco ? ' escolhido' : ''}" data-bloco="${esc(s.id)}" d="${arco(atual ? 166 : 174, atual ? 220 : 214, a0, a1)}" style="--c:${corSeg(s)}"><title>${hhmm(s.ini)}–${hhmm(s.fim)} · ${esc(rotulo(s))}</title></path>`;
    }
    for (let k = 0; k < 24; k += 3) {
      const a = ang(k * 60);
      const [x1, y1] = ponto(240, a), [x2, y2] = ponto(249, a), [x, y] = ponto(263, a);
      h += `<line class="marca-hora" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><text x="${x}" y="${(+y + 4).toFixed(1)}">${k}h</text>`;
    }
    const a = ang(p.minuto);
    const [px, py] = ponto(225, a), [qx, qy] = ponto(104, a); // o ponteiro começa fora do texto do meio
    h += `<line class="ponteiro" x1="${qx}" y1="${qy}" x2="${px}" y2="${py}"/><circle class="ponta" cx="${px}" cy="${py}" r="7"/><circle class="miolo" r="5"/>`;
    h += `<text class="hora-grande" y="-16">${p.hora}</text>`;
    const ativ = dormindo ? (FASE[S.sono.fase] || 'dormindo') : seg ? rotulo(seg).split(':')[0] : '';
    h += `<text class="ativ" y="20">${esc(ativ)}</text>`;
    h += `<text class="miudo" y="44">DIA ${S.retrato ? S.retrato.dia : '–'} · ${ritmo()}×</text>`;
    h += `<text class="miudo" y="66">${p.hora} / 24:00</text>`;
    $('anel').innerHTML = h;
    $('anel').classList.toggle('clicavel', S.vista === 'ciclo');
    $('legenda').innerHTML = [['trabalho', 'trabalho'], ['estudos', 'estudos'], ['hobby', 'hobby'], ['dia', 'dia'], ['sono', 'sono/livre']].map(([k, n]) => `<span style="--c:var(--${k})"><i></i>${n}</span>`).join('');
  }
  const ritmo = () => String(S.cab && S.cab.relogio ? S.cab.relogio.vel : 1).replace('.', ',');
  function status() {
    const { p, segs, seg, dormindo } = estadoAgora();
    const prox = segs.find((s) => s.ini > p.minuto);
    const r = S.retrato || { neuronios: [], sinapses: [] };
    const vivos = r.neuronios.filter((n) => n.kind !== 'adr').length, adrs = r.adrs || 0;
    const completo = S.vista === 'ciclo', orc = (S.cab && S.cab.orcamento) || {};
    $('estado').textContent = dormindo ? `Dormindo · ${FASE[S.sono.fase] || 'sono'}` : seg ? rotulo(seg) : '–';
    // o diário pode estar parado: os totais são do último dia escrito, com a data à vista
    const quando = dataBR(ultimoDia()).slice(0, 5);
    const refl = doUltimoDia('reflexao'), pesq = refl.filter((l) => l.pesquisa).length, iss = doUltimoDia('issue');
    const de = (n, lim) => (lim != null ? `${n}/${lim}` : n);
    const fila = todas().filter((l) => l.t === 'fila').pop();
    const linhas = [
      ['clock-3', 'Hora do cérebro', `${p.hora} · ${dataBR(p.data)}<small>Dia ${r.dia ?? '–'} · relógio em ${ritmo()}×</small>`],
      ['moon-star', 'Próxima transição', prox ? `${hhmm(prox.ini)} · ${esc(rotulo(prox).split(':')[0])}<small>em ${prox.ini - p.minuto} min do cérebro</small>` : '00:00 · sono<small>vira o dia</small>'],
      ['brain-circuit', 'Rede cognitiva', `${vivos} neurônios vivos<small>${adrs} ADR${adrs === 1 ? '' : 's'} · ${r.sinapses.length} sinapses</small>`],
      ['scan-search', `Pesquisa e reflexão`, `${de(pesq, orc.pesquisas_dia)} pesquisas em ${quando}<small>${refl.length} perguntas · ${iss.length} issue${iss.length === 1 ? '' : 's'}</small>`],
    ];
    if (completo) {
      if (fila) linhas.push(['activity', 'Fila de workflows', `${fila.total - fila.restam} de ${fila.total} concluídos<small>Rodada ${fila.rodada} · ${fila.restam} restantes</small>`]);
      const ag = S.cab && S.cab.agenda, pm = S.cab && S.cab.pomodoro;
      if (ag && pm) linhas.push(['clock-3', 'Agenda e pomodoros', `${ag.acorda}:00–${ag.dorme}:00<small>Foco ${pm.trabalho.foco}/${pm.trabalho.pausa} e ${pm.estudos.foco}/${pm.estudos.pausa} min</small>`]);
    }
    $('status').innerHTML = linhas.map(([i, a, b]) => `<div><dt>${icone(i)}${a}</dt><dd>${b}</dd></div>`).join('');
    $('abrir-diario').setAttribute('href', completo ? '#sonhos' : '#ciclo');
    $('abrir-diario').firstChild.textContent = completo ? 'Ir para os sonhos ' : 'Abrir diário e sonhos ';
    const cFila = fila ? ['Fila de pesquisa', `${fila.restam}/${fila.total}`, `Restantes · rodada ${fila.rodada}`] : ['Noites dormidas', S.noites.length, `nos últimos ${Object.keys(S.arquivos).length} dias do diário`];
    const numeros = S.vista === 'pesquisa' ? [
      cFila, [`Pesquisas · ${quando}`, de(pesq, orc.pesquisas_dia), 'buscas na web no último dia do diário'],
      [`Issues · ${quando}`, de(iss.length, orc.issues_dia), 'abertas no último dia do diário'],
      [`Perguntas · ${quando}`, refl.length, `${refl.filter((l) => l.sei).length} ele já sabia responder`],
    ] : [
      ['Rede cognitiva', r.neuronios.length, `${adrs} ADRs · ${r.sinapses.length} sinapses`],
      [`Pesquisas na web · ${quando}`, de(pesq, orc.pesquisas_dia), `${refl.length} perguntas feitas a si mesmo`],
      cFila, ['Ritmo circadiano', `${ritmo()}×`, 'dias do cérebro por dia real'],
    ];
    $('numeros').innerHTML = numeros.map(([a, n, d]) => `<div><dt>${a}</dt><dd><strong>${n}</strong><small>${d}</small></dd></div>`).join('');
  }

  // -- agenda de 24 horas -----------------------------------------------------------------------
  function agenda() {
    const { segs, seg } = estadoAgora();
    if (!S.bloco && seg) S.bloco = seg.id;
    $('agenda').innerHTML = segs.map((s) => `<button type="button" data-bloco="${esc(s.id)}" class="${s === seg ? 'atual' : ''}" aria-pressed="${s.id === S.bloco}" style="--c:${corSeg(s)}${['sono', 'livre'].includes(s.tipo) ? ';--ct:var(--sono-texto)' : ''}"><small>${hhmm(s.ini)}</small><b>${s.tipo}</b><span>${esc((s.area === 'trabalho' && s.assunto) || s.area || (s.tipo === 'livre' ? 'livre' : 'sono'))}</span></button>`).join('');
    blocoDetalhe();
  }
  function blocoDetalhe() {
    const s = ((S.cab && S.cab.segmentos) || []).find((x) => x.id === S.bloco);
    if (!s) { $('bloco-detalhe').innerHTML = ''; return; }
    const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
    const feitos = (S.arquivos[S.dia] || []).filter((l) => l.hora && min(l.hora) >= s.ini && min(l.hora) < s.fim).map(item).filter(Boolean);
    $('bloco-detalhe').innerHTML = `<h3>${esc(rotulo(s))} · ${hhmm(s.ini)}–${s.fim === 1440 ? '24:00' : hhmm(s.fim)}</h3>${feitos.length
      ? feitos.slice(0, 5).map((x) => `<p>${x[1]}</p>`).join('') + (feitos.length > 5 ? `<p class="apagado">e mais ${feitos.length - 5} no diário abaixo</p>` : '')
      : `<p class="apagado">Nada no diário de ${dataBR(S.dia)} neste bloco.</p>`}`;
  }
  function escolherBloco(id) {
    S.bloco = id;
    for (const b of $('agenda').children) b.setAttribute('aria-pressed', String(b.dataset.bloco === id));
    blocoDetalhe(); anel();
  }

  // -- linha do tempo do dia ------------------------------------------------------------------
  const chips = (itens) => (itens && itens.length ? `<div class="chips">${itens.map((i) => {
    const n = S.textos[i.id];
    return `<span class="chip"${n && AREA[n.area] ? ` title="${AREA[n.area]}"` : ''}>${icone('brain-circuit')}${esc(i.titulo)}</span>`;
  }).join('')}</div>` : '');
  function item(l) {
    const c = (a) => `style="--c:${a}"`;
    switch (l.t) {
      case 'dia':
        if (l.evento === 'acordar') return [c('var(--dia)'), `O que vou fazer hoje? (dia ${l.n})`, `<p>${esc(l.pensamento)}</p>${chips(l.itens.filter((i) => i.chave !== 'raiz'))}`];
        if (l.evento === 'foco') return [c(cor(l.area)), l.area === 'hobby' ? 'Treino (hobby)' : `Foco de ${l.area === 'trabalho' ? (TURNO[l.assunto] || 'trabalho') : 'estudos'}`,
          l.itens.map((i) => (S.textos[i.id] && S.textos[i.id].texto ? `<p>${esc(S.textos[i.id].texto)}</p>` : '')).join('') + chips(l.itens)];
        if (l.evento === 'pausa') return [c('var(--hobby)'), 'Pausa: hobby', (l.itens[0] && S.textos[l.itens[0].id] ? `<p>${esc(S.textos[l.itens[0].id].texto)}</p>` : '') + chips(l.itens)];
        return null;
      case 'fila':
        return [c('var(--trabalho)'), `Pesquisa de mercado: ${esc(l.titulo)}`, `<p>Workflow <code>${esc(l.workflow)}</code> · fila da rodada ${l.rodada}: faltam ${l.restam} de ${l.total}.</p>`];
      case 'projeto': {
        const fez = { planejado: 'Planejou a melhoria de amanhã', desligado: 'Escreveu o pedido do dia', enviado: 'Enviou o pedido ao Lovable', incerto: 'Enviou o pedido ao Lovable',
          aceito: 'Melhoria pronta no Lovable', retido: 'Deixou a melhoria para revisão' }[l.situacao] || 'Trabalhou num produto';
        return [c('var(--trabalho)'), `${fez}: ${esc(l.nome)}`, `<p>${esc(l.titulo)}</p>`];
      }
      case 'issue': {
        const tipo = { bug: 'um bug', feature: 'uma feature', melhoria: 'uma melhoria', tarefa: 'uma tarefa' }[l.categoria] || 'uma issue';
        const corpo = S.textos[l.id] && S.textos[l.id].texto ? `<p>${esc(S.textos[l.id].texto.split('\n').filter((x) => x && !x.startsWith('http')).slice(0, 3).join(' ')).slice(0, 400)}</p>` : '';
        return [c('var(--issue)'), `Abriu ${tipo}: issue #${l.numero}`, `<p><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.titulo)}</a></p>${corpo}`];
      }
      case 'reflexao': {
        const t = l.titulos || {};
        const pergunta = `<p><i>“${esc(l.pergunta)}”</i></p>`;
        if (l.sei) return [c(cor(l.area)), 'Autorreflexão: eu sei isso', `${pergunta}<p>Sim: ${esc(l.porque)}</p>${chips((l.fontes || []).map((i) => ({ id: i, titulo: t[i] })))}`];
        const pesq = l.pesquisa ? `<p>Não sabia (${esc(l.porque)}), então pesquisou na web e aprendeu:</p>${chips([{ id: l.pesquisa, titulo: t[l.pesquisa] }])}`
          : `<p>Não sabia (${esc(l.porque)}). ${l.sem_pesquisa ? `Não pesquisou: ${esc(l.sem_pesquisa)}.` : l.erro ? 'A pesquisa falhou.' : ''}</p>`;
        return [c('var(--duvida)'), 'Autorreflexão: eu sei isso? Não', pergunta + pesq];
      }
      case 'sono':
        if (l.fase === 'leve') return [c('var(--sono)'), `Foi dormir (noite ${l.noite})`, '<p>Sono leve: poda o que venceu e enfraquece as sinapses que não foram usadas.</p>'];
        if (l.fase === 'rem') return [c('var(--sono)'), 'Sono REM: começou a sonhar', ''];
        if (l.fase === 'profundo') return [c('var(--sono)'), 'Sono profundo', '<p>Fortalece as sinapses usadas e recalcula as vidas.</p>'];
        if (l.fase === 'acordado') return [c('var(--dia)'), 'Acordou', ''];
        return null;
      case 'sonho':
        if (!l.cena) return [c('var(--sono)'), `Sonhou com “${esc(l.titulo)}”`, ''];
        return [c('var(--sono)'), `Sonho, cena ${l.cena}`, `<p><i>${esc(l.texto)}</i></p>${chips(l.itens)}`];
      case 'noite': {
        const adrs = ((l.rem && l.rem.sorteio) || []).filter((x) => x.virou && x.codigo);
        return [c('var(--sono)'), `Fim da noite ${l.noite}${l.forcado ? ': acordado à força' : ''}`,
          `<p>${l.leve.expirados + l.leve.cascata} neurônios podados, ${l.leve.desfeitas} sinapses desfeitas${l.profundo ? `, ${l.profundo.fortalecidas} fortalecidas` : ''}. ${adrs.length ? `Virou ADR: ${adrs.map((x) => `${esc(x.codigo)} (${esc(x.titulo)})`).join(', ')}.` : 'Nenhum ADR.'} <a href="#sonhos">Ver o sonho</a></p>`];
      }
      case 'adr': return [c('var(--adr)'), `${esc(l.codigo)}: marcou para sempre`, `<p>${esc(l.titulo)} · <a href="#adrs">ler</a></p>`];
      case 'nasceu':
        if (l.papel === 'conversa') return [c('var(--chat)'), 'Conversou no chat', l.privado ? '<p>Conversa privada.</p>' : `<p>${esc(l.titulo)}</p>`];
        if (l.papel === 'pesquisa') return [c('var(--estudos)'), 'Pesquisou na web', `<p>${esc(l.titulo)}</p>`];
        if (l.papel === 'manual') return [c('var(--voce)'), 'Um neurônio seu', `<p>${esc(l.titulo)}</p>`];
        return null;
      case 'morreu': {
        if (l.motivo && l.motivo.startsWith('esquecido')) return [c('var(--perda)'), 'Esqueceu (acordado à força)', chips(l.ids.map((i) => ({ id: i, titulo: l.titulos[i] })))];
        return null;
      }
      default: return null;
    }
  }
  const ICONE = { fila: 'scan-search', projeto: 'workflow', issue: 'circle-alert', reflexao: 'search', sono: 'moon', sonho: 'cloud-moon', noite: 'moon-star', adr: 'book-lock' };
  function iconeLinha(l) {
    if (l.t === 'dia') return { acordar: 'sun', pausa: 'coffee' }[l.evento] || (l.area === 'trabalho' ? 'workflow' : 'book-open');
    if (l.t === 'sono' && l.fase === 'acordado') return 'sun';
    if (l.t === 'nasceu') return l.papel === 'pesquisa' ? 'search' : 'brain-circuit';
    return ICONE[l.t] || 'brain-circuit';
  }
  function seloLinha(l) {
    const nome = l.t === 'dia' ? l.evento : l.t === 'nasceu' ? l.papel : { fila: 'pesquisa', projeto: 'produto', reflexao: 'reflexão', morreu: 'poda' }[l.t] || l.t;
    return `${nome}${['foco', 'reflexão'].includes(nome) && AREA[l.area] ? ` · ${AREA[l.area]}` : ''}`.toUpperCase();
  }
  const eventos = (d) => (S.arquivos[d] || []).map((l) => [l, item(l)]).filter(([, x]) => x);
  function linhaDoTempo() {
    const dias = Object.keys(S.arquivos).sort().reverse();
    $('dias').innerHTML = dias.map((d) => `<button type="button" data-dia="${d}" aria-pressed="${d === S.dia}">${dataBR(d).slice(0, 5)}<small>${eventos(d).length} eventos</small></button>`).join('');
    $('sel-dia').value = S.dia;
    lista('linha', eventos(S.dia).reverse().map(([l, [st, oque, corpo]]) =>
      `<li ${st}><time>${esc(l.hora)}</time><span class="sinal">${icone(iconeLinha(l))}</span><div class="corpo"><span class="selo">${seloLinha(l)}</span><h3>${oque}</h3>${corpo}</div></li>`),
    '<li class="vazio">Nada aconteceu ainda neste dia.</li>');
  }
  function escolherDia(d) {
    S.dia = d; delete S.mais.linha;
    linhaDoTempo(); blocoDetalhe();
  }

  function registros() {
    const ls = todas().filter((l) => l.t === 'noite' || l.t === 'adr' || (l.t === 'sono' && l.fase !== 'rem') || (l.t === 'dia' && l.evento === 'acordar'))
      .map((l) => [l, item(l)]).filter(([, x]) => x);
    $('registros').innerHTML = ls.slice(-6).reverse().map(([l, x]) => `<p>${dataBR(l._arq).slice(0, 5)} ${esc(l.hora)} · ${x[1]}</p>`).join('')
      + '<p>As conversas do chat aparecem no diário; das privadas, só o horário.</p>';
  }

  // -- sonhos ---------------------------------------------------------------------------------
  function sonhos() {
    const noites = [...S.noites];
    const feitas = new Set(noites.map((n) => n.noite));
    const atual = S.sono && S.sono.dormindo ? S.sono.noite : null;
    if (atual && !feitas.has(atual)) noites.push({ noite: atual, emCurso: true, rem: { cenas: [] } });
    if (!noites.length) { $('sonhos').innerHTML = '<p class="vazio">O cérebro ainda não dormiu nenhuma noite.</p>'; return; }
    noites.reverse();
    const n = noites.find((x) => x.noite === S.noite) || noites[0];
    $('noites').innerHTML = noites.map((x) => `<button type="button" data-noite="${x.noite}" aria-pressed="${x === n}">${icone('cloud-moon')}Noite ${x.noite}</button>`).join('');
    const desenhaNoite = () => {
      const ev = S.sonhos[n.noite] || [];
      const inicio = ev.find((x) => !x.cena);
      const titulo = (n.rem && n.rem.titulo) || (inicio && inicio.titulo);
      const cenas = ev.filter((x) => x.cena).sort((a, b) => a.cena - b.cena);
      const quando = n.inicio ? `${partes(n.inicio).hora} de ${dataBR(partes(n.inicio).data)}` : (ev[0] ? `${ev[0].hora}` : '');
      const sorteio = (n.rem && n.rem.sorteio) || [], viraram = sorteio.filter((x) => x.virou).length;
      let h = `<div class="noite"><div class="noite-capa"><span class="selo">SONO REM · ${n.emCurso ? 'SONHANDO AGORA' : `NOITE ${n.noite}`}</span>`;
      h += `<h3>${titulo ? esc(titulo) : n.emCurso ? 'Ainda no sono leve' : 'Noite sem sonho'}</h3>`;
      h += `<p>${titulo ? 'No REM o cérebro escolhe um neurônio do dia e sonha com ele. As cenas são associações de vida curta: não são fatos.' : n.emCurso ? 'O REM vem a 40% da noite.' : 'Nada vivido para sonhar.'}</p><p>Dormiu às ${esc(quando)}${n.forcado ? ' · acordado à força' : ''}${n.rem && n.rem.interrompido ? ' · o sonho foi interrompido' : ''}.</p></div>`;
      if (cenas.length) h += '<div class="noite-cenas">' + cenas.map((x) => `<div class="cena"><span>CENA ${String(x.cena).padStart(2, '0')}</span><p>${esc(x.texto)}</p>${(x.itens || []).length ? `<small>${icone('git-branch')}${x.itens.map((i) => esc(i.titulo)).join(' · ')}</small>` : ''}</div>`).join('') + '</div>';
      h += '</div>';
      if (n.leve) {
        h += `<dl class="consolidacao"><div><dt>SONO LEVE</dt><dd><strong>${n.leve.enfraquecidas}</strong><small>sinapses enfraquecidas · ${n.leve.desfeitas} desfeitas</small></dd></div>
          <div><dt>MEMÓRIAS EXPIRADAS</dt><dd><strong>${n.leve.expirados + n.leve.cascata}</strong><small>${n.leve.expirados + n.leve.cascata ? 'neurônios podados' : 'nenhuma'}</small></dd></div>
          <div><dt>SONO PROFUNDO</dt><dd><strong>${n.profundo ? n.profundo.fortalecidas : 0}</strong><small>${n.profundo ? 'sinapses fortalecidas' : 'não aconteceu'}</small></dd></div>
          <div class="atencao"><dt>${icone('shield-alert')}CONSOLIDAÇÃO</dt><dd><strong>${viraram}</strong><small>de ${sorteio.length} sorteados viraram ADR</small></dd></div></dl>`;
      }
      if (n.vivos) {
        const { python: vp, ia: vi, mistura: vm } = n.vivos;
        h += `<details><summary>Dados atualizados nesta noite: ${vp.rodaram} por Python, ${vi.rodaram} por IA</summary><ul>`
          + vp.itens.map((x) => `<li>${esc(x.titulo)}: ${esc(x.texto)}${x.antes ? ` (antes ${esc(x.antes)})` : ''}</li>`).join('')
          + vi.itens.map((x) => `<li>${esc(x.titulo)}: ${esc(x.resumo || 'nada mudou')}</li>`).join('')
          + `</ul><p>Neurônios do cérebro: ${vm.estatico}% md, ${vm.python}% Python e ${vm.ia}% IA.</p></details>`;
      }
      if (sorteio.length) {
        h += `<details><summary>Ver o sorteio de ADR desta noite</summary><table class="sorteio"><thead><tr><th>Neurônio</th><th class="num">Chance</th><th class="num">Sorte</th><th>Resultado</th></tr></thead><tbody>`
          + sorteio.slice(0, 8).map((x) => `<tr class="${x.virou ? 'virou' : ''}"><td>${esc(x.titulo)}</td><td class="num">${pct(x.chance)}</td><td class="num">${(x.sorte ?? 0).toFixed(2)}</td><td>${x.virou ? esc(x.codigo || 'ADR') : '—'}</td></tr>`).join('')
          + '</tbody></table></details>';
      }
      if (n.forcado) {
        const perdas = [];
        if (n.perdidos && n.perdidos.length) perdas.push(`perdeu a chance de ADR: ${n.perdidos.map((x) => esc(x.titulo)).join(', ')}`);
        if (n.profundo_pulado) perdas.push('pulou o sono profundo');
        if (n.esquecidos && n.esquecidos.length) perdas.push(`esqueceu: ${n.esquecidos.map((x) => esc(x.titulo)).join(', ')}`);
        h += `<p class="perdas">Acordado à força: ${perdas.join('; ') || 'sem perdas'}.</p>`;
      }
      return h;
    };
    $('sonhos').innerHTML = desenhaNoite();
  }

  // -- grafo orgânico (neuronios.js) ------------------------------------------------------------
  let cer3d = null;
  const ROT = { ...AREA, adr: 'ADRs' };
  window.__agoraCerebro = () => agoraCerebro();
  function grafo() {
    const r = S.retrato;
    if (!cer3d) cer3d = new window.Neuronios($('grafo'), { onSelect: (id) => { S.sel = id; painel(id); } });
    cer3d.setRetrato(r);
    if (!r) return;
    const fortes = r.sinapses.filter((x) => x[2] >= 0.5).length;
    $('grafo-info').textContent = `${r.neuronios.length} neurônios · ${r.sinapses.length} sinapses (${fortes} fortes)`;
    $('grafo-retrato').textContent = `retrato das ${r.hora}, dia ${r.dia}`;
    $('grafo-dica').textContent = matchMedia('(pointer: coarse)').matches ? 'ARRASTE PARA MOVER · PINÇA PARA ZOOM · TOQUE PARA INSPECIONAR'
      : S.vista === 'agora' ? 'ARRASTE PARA MOVER · CTRL + ROLAGEM PARA ZOOM · CLIQUE PARA INSPECIONAR' : 'ARRASTE PARA MOVER · ROLAGEM PARA ZOOM · CLIQUE PARA INSPECIONAR';
    // a busca, a escolha e os filtros acompanham o retrato
    const nomes = [...r.neuronios].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
    $('nr-lista').innerHTML = nomes.map((n) => `<option value="${esc(n.titulo)}">`).join('');
    $('nr-escolha').innerHTML = nomes.map((n) => `<option value="${esc(n.id)}">${esc(n.titulo)}</option>`).join('');
    filtros();
    painel(S.sel);
  }
  function filtros() {
    const areas = cer3d.areas().sort(), todasVisiveis = !cer3d.ocultas.size;
    $('nr-areas').innerHTML = `<button type="button" data-area="" aria-pressed="${todasVisiveis}" style="--c:var(--accent)"><i></i>Todas</button>`
      + areas.map((a) => `<button type="button" data-area="${esc(a)}" aria-pressed="${!todasVisiveis && !cer3d.ocultas.has(a)}" style="--c:${a === 'adr' ? 'var(--adr)' : cor(a)}"><i></i>${esc((ROT[a] || a).toLowerCase())}</button>`).join('');
  }
  const doRetrato = (id) => S.retrato && S.retrato.neuronios.find((x) => x.id === id);
  // sem escolha, a ficha mostra a âncora do trabalho, sem apagar o resto do desenho
  function painel(escolhido) {
    const p = $('painel');
    const compacta = celular.matches && document.fullscreenElement === $('grafo-area');
    p.hidden = compacta && !doRetrato(escolhido);
    if (!S.retrato || !S.retrato.neuronios.length) { $('painel').innerHTML = '<p class="vazio">Nenhum neurônio no retrato.</p>'; return; }
    const id = doRetrato(escolhido) ? escolhido : S.retrato.neuronios[0].id;
    $('nr-escolha').value = id;
    const fechar = compacta ? `<button type="button" class="so-icone fechar-ficha" aria-label="Fechar ficha">${icone('x')}</button>` : '';
    p.innerHTML = fechar + fichaNeuronio(id, true);
    if (compacta) p.scrollTop = 0;
  }
  const CADEADO = '<span aria-hidden="true">🔒</span>';
  // comTexto: no grafo, com as ligações em caixas e o texto; nas memórias, ligações em linhas
  function fichaNeuronio(id, comTexto, simples) {
    const n = doRetrato(id), t = S.textos[id];
    const pais = n.pais.map(doRetrato).filter(Boolean);
    const resta = n.expira ? duracao(n.expira - agoraCerebro()) : 'para sempre';
    const viz = S.retrato.sinapses.filter(([a, b]) => a === id || b === id).map(([a, b, f]) => [doRetrato(a === id ? b : a), f, a === id]).filter(([v]) => v).sort((x, y) => y[1] - x[1]);
    return `<div class="ficha-neuronio"><span class="selo">${n.kind === 'adr' ? `${CADEADO} ADR · IMUTÁVEL` : n.hipotese ? 'HIPÓTESE DO SONHO · NÃO É FATO' : 'NEURÔNIO'}</span><h3>${esc(n.titulo)}</h3>
      <dl><dt>Área original</dt><dd>${esc((AREA[n.area] || n.area || '').toLowerCase())}</dd>
      ${n.papel ? `<dt>Papel</dt><dd>${esc(n.papel === 'ancora' ? 'âncora' : n.papel)}</dd>` : ''}
      <dt>Impacto</dt><dd>${pct(n.impacto)}</dd><dt>Vida restante</dt><dd>${resta}</dd><dt>Usos</dt><dd>${n.usos}</dd>
      <dt>Composição Python / IA</dt><dd>${pct(n.py)} / ${pct(1 - n.py)}</dd>
      ${n.adr ? `<dt>ADR</dt><dd>${esc(n.adr)}</dd>` : ''}
      ${pais.length ? `<dt>Nasceu de</dt><dd>${pais.map((x) => esc(x.titulo)).join(', ')}</dd>` : ''}</dl>
      ${viz.length ? `<div class="vizinhos${simples ? ' simples' : ''}"><span>SINAPSES NAVEGÁVEIS</span>${viz.map(([v, f, sai]) => `<button type="button" data-ir="${esc(v.id)}">${simples ? esc(v.titulo) : `${sai ? '→' : '←'} ${esc(v.titulo)}<small>${Math.round(f * 100)}% de força</small>`}</button>`).join('')}</div>` : ''}
      ${!comTexto ? '' : t && t.texto ? `<div class="documento">${esc(t.texto)}</div>` : t && t.privado ? '<div class="documento">Conversa privada.</div>' : ''}</div>`;
  }
  function ligarGrafo() {
    $('painel').addEventListener('click', (e) => {
      if (e.target.closest('.fechar-ficha')) {
        cer3d.soltarFoco();
        $('nr-tela').focus();
        return;
      }
      const ir = e.target.closest('[data-ir]');
      if (ir && cer3d) cer3d.focar(ir.dataset.ir);
    });
    $('zoom-mais').onclick = () => cer3d && cer3d.zoom(1 / 1.3);
    $('zoom-menos').onclick = () => cer3d && cer3d.zoom(1.3);
    $('zoom-tudo').onclick = () => cer3d && cer3d.fit();
    $('nr-girar').onclick = () => cer3d && cer3d.girar();
    $('nr-escolha').onchange = () => cer3d && cer3d.focar($('nr-escolha').value);
    // na tela cheia, a ficha do neurônio vai junto, por cima do desenho
    document.addEventListener('fullscreenchange', () => {
      const cheia = document.fullscreenElement === $('grafo-area');
      (cheia ? $('grafo-area') : $('grafo-lado')).append($('painel'));
      if (celular.matches || $('painel').hidden || $('painel').querySelector('.fechar-ficha')) painel(S.sel);
    });
    celular.addEventListener('change', () => {
      if (document.fullscreenElement === $('grafo-area')) painel(S.sel);
    });
    // na visão geral a rolagem continua rolando a página; o zoom pede Ctrl
    $('grafo-area').addEventListener('wheel', (e) => { if (S.vista === 'agora' && !e.ctrlKey && !document.fullscreenElement) e.stopPropagation(); }, { capture: true, passive: true });
    $('nr-tela').onclick = () => {
      const area = $('grafo-area');
      if (document.fullscreenElement) document.exitFullscreen(); else if (area.requestFullscreen) area.requestFullscreen();
    };
    $('nr-passeio').onclick = () => {
      if (!cer3d) return;
      const on = cer3d.alternarPasseio();
      $('nr-passeio').setAttribute('aria-pressed', String(on));
    };
    setInterval(() => { if (cer3d && $('nr-passeio').getAttribute('aria-pressed') === 'true' && !cer3d.passeio) $('nr-passeio').setAttribute('aria-pressed', 'false'); }, 500);
    const buscar = () => {
      const q = $('nr-busca').value.trim().toLowerCase();
      if (!q || !S.retrato || !cer3d) return;
      const n = S.retrato.neuronios.find((x) => x.titulo.toLowerCase() === q) || S.retrato.neuronios.find((x) => x.titulo.toLowerCase().includes(q));
      if (n) { cer3d.focar(n.id); $('nr-busca').blur(); }
    };
    $('nr-voar').onclick = buscar;
    $('nr-busca').addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
    $('nr-areas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-area]');
      if (!b || !cer3d) return;
      // "Todas" mostra tudo; a primeira área isola; as seguintes somam ou saem; sem nenhuma, volta tudo
      const areas = cer3d.areas(), a = b.dataset.area;
      const ligadas = new Set(cer3d.ocultas.size ? areas.filter((x) => !cer3d.ocultas.has(x)) : []);
      if (!a) ligadas.clear(); else if (ligadas.has(a)) ligadas.delete(a); else ligadas.add(a);
      cer3d.filtrar(ligadas.size ? areas.filter((x) => !ligadas.has(x)) : []);
      filtros();
      $('nr-areas').querySelector(`[data-area="${a}"]`).focus();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.vista === 'cerebro' && cer3d && S.sel) cer3d.soltarFoco();
    });
  }

  // -- ADRs -----------------------------------------------------------------------------------
  function md(texto) {
    const linhas = esc(texto).split('\n');
    let h = '', lista = false;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>');
    for (const l of linhas) {
      if (l.startsWith('- ')) { if (!lista) { h += '<ul>'; lista = true; } h += `<li>${inline(l.slice(2))}</li>`; continue; }
      if (lista) { h += '</ul>'; lista = false; }
      if (l.startsWith('## ')) h += `<h3>${inline(l.slice(3))}</h3>`;
      else if (l.startsWith('# ')) continue; // o título já está no cabeçalho do cartão
      else if (l.trim() === '---') h += '<hr>';
      else if (l.trim()) h += `<p>${inline(l)}</p>`;
    }
    return h + (lista ? '</ul>' : '');
  }
  function memorias() {
    const q = $('mem-busca').value.trim().toLowerCase(), r = S.retrato || { neuronios: [] };
    const nome = (a) => a.titulo.replace(/^ADR-\d+ · /, '');
    const perm = [...S.adrs].reverse().filter((a) => a.titulo.toLowerCase().includes(q));
    const vivas = r.neuronios.filter((n) => n.kind !== 'adr' && n.titulo.toLowerCase().includes(q));
    if (!S.memoria && perm[0]) S.memoria = perm[0].codigo;
    const botao = (id, h) => `<button type="button" class="item-lista" data-memoria="${esc(id)}" aria-pressed="${id === S.memoria}">${h}</button>`;
    $('mem-conta').textContent = `${r.adrs || 0} ADRs · IMUTÁVEIS`;
    lista('decisoes', perm.map((a) => botao(a.codigo, `<span>${CADEADO} ${esc(a.codigo)}</span><strong>${esc(nome(a))}</strong><small>Área ${esc((AREA[a.area] || a.area || '').toLowerCase())} · dia ${a.dia}</small>`)),
      q ? '<p class="vazio">Nenhuma decisão com esse nome.</p>' : `<p class="vazio">Nenhum ADR nos últimos ${Object.keys(S.arquivos).length} dias do diário.</p>`);
    lista('vivas', vivas.map((n) => botao(n.id, `<strong>${esc(n.titulo)}</strong>`)), '<p class="vazio">Nenhuma memória viva com esse nome.</p>');
    documento();
    const noite = S.noites[S.noites.length - 1], sorteio = (noite && noite.rem && noite.rem.sorteio) || [];
    $('candidatos').innerHTML = sorteio.slice(0, 6).map((x) => `<article><h3>${esc(x.titulo)}</h3><p>Chance ${pct(x.chance)} · sorte ${(x.sorte ?? 0).toFixed(2)}</p><span class="selo">${x.virou ? esc(x.codigo || 'VIROU ADR') : 'CANDIDATO'}</span></article>`).join('') || '<p class="vazio">Nenhum candidato na última noite.</p>';
    $('poda').textContent = noite && noite.leve ? `Noite ${noite.noite}: ${noite.leve.expirados + noite.leve.cascata} neurônios podados e ${noite.leve.desfeitas} sinapses desfeitas.` : '';
  }
  function documento() {
    const a = S.adrs.find((x) => x.codigo === S.memoria), id = a ? a.id : S.memoria;
    const n = doRetrato(id);
    if (!a && !n) { $('mem-painel').innerHTML = '<p class="vazio">Escolha uma memória na lista.</p>'; return; }
    let h = n ? fichaNeuronio(id, !a, true) : `<div class="ficha-neuronio"><span class="selo">${CADEADO} ADR · IMUTÁVEL</span><h3>${esc(a.titulo)}</h3></div>`;
    if (a) {
      const [, hash, antes] = (a.corpo || '').match(/_hash: `(\w+)` · anterior: `(\w*)`_/) || [];
      const corpo = (a.corpo || '').replace(/\n---\s*\n_hash:[^\n]*/, '');
      h += `<div class="documento formatado" tabindex="0" role="region" aria-label="Texto do ADR">${md(corpo)}</div>`;
      if (hash) h += `<dl class="hashes"><dt>Hash</dt><dd>${hash}</dd><dt>Hash anterior</dt><dd>${antes || 'Origem da cadeia'}</dd></dl>`;
    }
    $('mem-painel').innerHTML = h;
  }
  function escolherMemoria(id, rolar) {
    S.memoria = id;
    for (const b of document.querySelectorAll('[data-memoria]')) b.setAttribute('aria-pressed', String(b.dataset.memoria === id));
    documento();
    if (rolar && matchMedia('(max-width: 760px)').matches) $('mem-documento').scrollIntoView();
  }

  // -- pesquisa: fila de workflows, dúvidas e issues --------------------------------------------
  let filaEscolhida;
  // os textos vêm em Markdown: tira as marcas de título e de negrito
  const semMarcas = (t) => t.replaceAll('**', '').replace(/^#{1,6}\s+/gm, '').trim();
  function resumoFila(l) {
    if (!l) return '';
    const dia = S.arquivos[l._arq];
    const trabalho = (x) => x.t === 'dia' && x.evento === 'foco' && x.area === 'trabalho';
    let foco = dia.find((x) => trabalho(x) && x.hora === l.hora);
    for (let i = l.indice + 1; !foco && i < dia.length && dia[i].t !== 'fila'; i++) {
      if (trabalho(dia[i])) foco = dia[i];
    }
    const texto = semMarcas((foco?.itens || []).map((item) => S.textos[item.id]?.texto).filter(Boolean).join('\n'));
    return `<h3>${esc(l.titulo)}</h3><p>${esc(texto || 'Sem texto no diário para esta pesquisa.')}</p>
      <small>${esc(l.workflow)} · rodada ${esc(l.rodada)} · ${esc(dataBR(l._arq))} ${esc(l.hora)}</small>`;
  }

  function aprendeu(texto) {
    if (!texto) return '';
    texto = semMarcas(texto);
    const letras = [...texto];
    const longo = letras.length > 220;
    return `<div class="aprendeu"><strong>O que aprendeu</strong>
      <p>${esc(letras.slice(0, 220).join(''))}${longo ? '…' : ''}</p>
      ${longo ? `<details><summary>Ler tudo</summary><p>${esc(texto)}</p></details>` : ''}</div>`;
  }

  function pesquisa() {
    const ls = Object.keys(S.arquivos).sort().flatMap((d) =>
      S.arquivos[d].map((l, indice) => ({ ...l, _arq: d, indice }))).reverse();
    const filas = ls.filter((l) => l.t === 'fila');
    $('banda-filas').hidden = !filas.length;
    const opcoes = (id, nome, vs) => {
      const v = $(id).value;
      $(id).innerHTML = `<option value="">${nome}</option>` + [...new Set(vs)].map((x) => `<option value="${x}">${id === 'fila-dia' ? dataBR(x) : `Rodada ${x}`}</option>`).join('');
      $(id).value = [...$(id).options].some((o) => o.value === v) ? v : '';
    };
    opcoes('fila-dia', 'Todos os dias', filas.map((l) => l._arq));
    opcoes('fila-rodada', 'Todas as rodadas', filas.map((l) => String(l.rodada)));
    const vistos = filas.filter((l) => (!$('fila-dia').value || l._arq === $('fila-dia').value) && (!$('fila-rodada').value || String(l.rodada) === $('fila-rodada').value));
    $('fila-conta').textContent = `${vistos.length} pesquisa${vistos.length === 1 ? '' : 's'}`;
    const chave = (l) => `${l._arq}:${l.indice}`;
    const visiveis = vistos.slice(0, mostrados('filas'));
    const atual = visiveis.find((l) => chave(l) === filaEscolhida) || visiveis[0];
    filaEscolhida = atual && chave(atual);
    lista('filas', vistos.map((l) => {
      const feitos = l.total - l.restam;
      return `<button type="button" class="ficha" data-fila="${esc(chave(l))}" aria-pressed="${l === atual}">
        <span class="selo">PESQUISADO · ${esc(dataBR(l._arq).slice(0, 5))} ${esc(l.hora)}</span>
        <span class="titulo">${esc(l.titulo)}</span><span class="workflow">${esc(l.workflow)}</span>
        <span class="medida"><span style="width:${Math.round((feitos / l.total) * 100)}%"></span></span>
        <span class="rodada">${esc(feitos)} de ${esc(l.total)} da rodada ${esc(l.rodada)}</span></button>`;
    }), '<p class="vazio">Nenhuma pesquisa com esses filtros.</p>');
    $('resumo-fila').innerHTML = resumoFila(atual);
    $('filas').onclick = (evento) => {
      const botao = evento.target.closest('button[data-fila]');
      if (!botao || botao.dataset.fila === filaEscolhida) return;
      $('filas').querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
      botao.setAttribute('aria-pressed', 'true');
      filaEscolhida = botao.dataset.fila;
      $('resumo-fila').innerHTML = resumoFila(visiveis.find((l) => chave(l) === filaEscolhida));
    };
    lista('duvidas', ls.filter((l) => l.t === 'reflexao' && l.pesquisa).map((l) => {
      return `<article><span class="selo">${esc((AREA[l.area] || '').toUpperCase())} · ${dataBR(l._arq).slice(0, 5)} ${esc(l.hora)}</span><h3>${esc((l.titulos || {})[l.pesquisa] || 'Pesquisa')}</h3><p>${esc(l.pergunta)}</p>${aprendeu(S.textos[l.pesquisa]?.texto)}</article>`;
    }), '<p class="vazio">Nenhuma pesquisa na web nestes dias.</p>');
    const iss = ls.filter((l) => l.t === 'issue');
    $('banda-issues').hidden = !iss.length;
    lista('issues', iss.map((l) => `<details class="issue"><summary><span>#${l.numero} · ${esc(l.categoria)}</span><strong>${esc(l.titulo)}</strong><small>${esc(l.repo || '')} · ${dataBR(l._arq)}</small></summary><div class="aprendeu">${S.textos[l.id] && S.textos[l.id].texto ? `<p>${esc(S.textos[l.id].texto)}</p>` : ''}<p><a href="${esc(l.url)}" target="_blank" rel="noopener">Abrir a issue no GitHub</a></p></div></details>`), '');
  }

  // -- vistas ---------------------------------------------------------------------------------
  const celular = matchMedia('(max-width: 760px)');
  const naTela = {}; // o desenho só nasce, e só gasta quadros, quando aparece na tela
  function vistaDoGrafo() {
    if (S.retrato && naTela.grafo && ['agora', 'cerebro'].includes(S.vista)) grafo();
  }
  new IntersectionObserver(([e]) => {
    naTela.grafo = e.isIntersecting;
    if (cer3d) cer3d.pausado = !e.isIntersecting;
    if (e.isIntersecting && (!cer3d || naTela.velho)) { naTela.velho = false; vistaDoGrafo(); }
  }, { rootMargin: '150px' }).observe($('grafo-area'));
  function desenhar() {
    topo();
    if (['agora', 'ciclo', 'pesquisa'].includes(S.vista)) status();
    if (['agora', 'ciclo'].includes(S.vista)) anel();
    if (S.vista === 'ciclo') { agenda(); linhaDoTempo(); sonhos(); registros(); }
    if (['agora', 'cerebro'].includes(S.vista)) { if (naTela.grafo) vistaDoGrafo(); else naTela.velho = true; }
    if (S.vista === 'adrs') memorias();
    if (S.vista === 'pesquisa') pesquisa();
  }
  function trocarVista() {
    const v = (location.hash || '#agora').slice(1);
    const antes = S.vista;
    S.vista = ATALHO[v] ? 'ciclo' : VISTA[v] ? v : 'agora';
    for (const s of document.querySelectorAll('[data-em]')) s.hidden = !s.dataset.em.split(' ').includes(S.vista);
    // no celular a visão geral não carrega o desenho pesado: ele fica na página própria
    if (S.vista === 'agora' && celular.matches) $('banda-grafo').hidden = true;
    $('banda-grafo').querySelector('h2').hidden = S.vista === 'cerebro';
    $('banda-grafo').classList.toggle('compacta', S.vista === 'agora');
    $('banda-grafo').style.cssText = S.vista === 'cerebro' ? 'margin:0;padding:0;border:0' : '';
    for (const a of document.querySelectorAll('.site-nav a[data-vista]')) {
      if (a.dataset.vista === S.vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    menu(false);
    if (S.cab) desenhar();
    if (ATALHO[v]) $(ATALHO[v]).scrollIntoView(); else if (antes !== S.vista) window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function menu(abrir) {
    const estava = $('lateral').classList.contains('aberta');
    $('lateral').classList.toggle('aberta', abrir);
    $('abrir-menu').setAttribute('aria-expanded', String(abrir));
    if (abrir) $('fechar-menu').focus(); else if (estava) $('abrir-menu').focus();
  }

  window.addEventListener('hashchange', trocarVista);
  celular.addEventListener('change', trocarVista);
  $('abrir-menu').onclick = () => menu(true);
  $('fechar-menu').onclick = () => menu(false);
  $('lateral').addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('lateral').classList.contains('aberta')) menu(false); });
  $('sel-cerebro').onchange = () => { location.href = $('sel-cerebro').value + location.hash; };
  $('sel-dia').onchange = () => {
    escolherDia($('sel-dia').value);
    if (S.vista !== 'ciclo') location.hash = '#ciclo';
    setTimeout(() => $('banda-diario').scrollIntoView(), 60);
  };
  $('reler').onclick = async () => {
    let txt;
    try { await carregar(true); txt = `Diário relido às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`; } catch (e) { txt = `Não consegui reler o diário (${e.message}).`; }
    $('nota').hidden = false; $('nota').textContent = txt;
  };
  document.addEventListener('click', (e) => {
    const alvo = (x) => e.target.closest(x);
    let b;
    if ((b = alvo('button[data-dia]'))) { escolherDia(b.dataset.dia); $('dias').querySelector(`[data-dia="${b.dataset.dia}"]`).focus(); }
    else if ((b = alvo('button[data-noite]'))) { S.noite = Number(b.dataset.noite); sonhos(); $('noites').querySelector(`[data-noite="${S.noite}"]`).focus(); }
    else if (S.vista === 'ciclo' && (b = alvo('[data-bloco]'))) escolherBloco(b.dataset.bloco);
    else if ((b = alvo('[data-memoria]'))) escolherMemoria(b.dataset.memoria, true);
    else if ((b = alvo('#mem-painel [data-ir]'))) { const a = S.adrs.find((x) => x.id === b.dataset.ir); escolherMemoria(a ? a.codigo : b.dataset.ir); }
    else if ((b = alvo('[data-mais]'))) {
      const id = b.dataset.mais, k = mostrados(id);
      S.mais[id] = k + PASSO;
      ({ linha: linhaDoTempo, decisoes: memorias, vivas: memorias, filas: pesquisa, duvidas: pesquisa, issues: pesquisa })[id]();
      const novo = $(id).children[k]; // quem usa teclado continua a leitura no primeiro item novo
      if (novo) { if (!novo.matches('button')) novo.tabIndex = -1; novo.focus({ preventScroll: true }); }
    }
  });
  $('mem-busca').addEventListener('input', () => { delete S.mais.decisoes; delete S.mais.vivas; memorias(); });
  for (const id of ['fila-dia', 'fila-rodada']) $(id).onchange = () => { delete S.mais.filas; pesquisa(); };
  ligarGrafo();
  trocarVista();
  carregar(true).then(() => { const b = ATALHO[location.hash.slice(1)]; if (b) $(b).scrollIntoView(); }).catch((e) => {
    $('subtitulo').textContent = 'O diário do cérebro ainda não chegou aqui.';
    $('aviso').textContent = `Não consegui ler o diário (${e.message}).`;
  });
  setInterval(() => carregar(false).catch(() => {}), ATUALIZAR_MS);
  setInterval(() => { if (S.cab && ['agora', 'ciclo'].includes(S.vista)) { anel(); status(); topo(); } }, 10_000);
})();
