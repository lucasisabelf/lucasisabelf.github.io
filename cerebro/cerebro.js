/* THE BRAIN no GitHub Pages: tudo vem do diário (dados/indice.json e dados/<cérebro>/<dia>.jsonl). */
(() => {
  'use strict';

  const DIAS_CARREGADOS = 10;
  const ATUALIZAR_MS = 10_000; // recarrega o diário a cada 10 s (o GitHub Pages é estático: sem SSE)
  const AREA = {
    trabalho: 'Trabalho', estudos: 'Estudos', hobby: 'Hobby', dia: 'Dia', sono: 'Sonho', chat: 'Conversa', voce: 'Você',
  };
  const FASE = { leve: 'sono leve', rem: 'sono REM', 'rem-fim': 'sono REM', profundo: 'sono profundo', 'profundo-fim': 'sono profundo' };

  const S = { idx: null, arquivos: {}, cab: null, retrato: null, textos: {}, sel: null, dia: null, vista: 'agora', view: null };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cor = (area) => `var(--${AREA[area] ? area : 'voce'})`;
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
    const idx = JSON.parse(await buscar('indice.json'));
    const trocou = !S.idx || S.idx.atual !== idx.atual;
    if (trocou) S.arquivos = {};
    S.idx = idx;
    const dias = idx.dias.slice(-DIAS_CARREGADOS);
    const pedir = dias.filter((d, k) => tudo || trocou || !S.arquivos[d] || k >= dias.length - 2);
    await Promise.all(pedir.map(async (d) => { S.arquivos[d] = ler(await buscar(`${idx.atual}/${d}.jsonl`)); }));
    for (const d of Object.keys(S.arquivos)) if (!dias.includes(d)) delete S.arquivos[d];
    montar();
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

  // -- topo -----------------------------------------------------------------------------------------
  function topo() {
    const d = S.cab && S.cab.def;
    if (!d) return;
    $('titulo').textContent = `O cérebro de ${d.nome}`;
    document.title = `Cérebro de ${d.nome} | TechEcode`;
    const nasceu = d.criado_em ? new Date(d.criado_em).toLocaleDateString('pt-BR', { timeZone: tz() }) : '';
    $('subtitulo').textContent = `Um cérebro artificial que vive no meu PC: acorda, trabalha e estuda em pomodoros, usa as pausas no hobby, dorme, sonha e guarda para sempre o que marca. Nasceu em ${nasceu}.`;
    $('areas').innerHTML = ['trabalho', 'estudos', 'hobby'].map((k) => `<li style="border-color:${cor(k)}"><b style="color:${cor(k)}">${AREA[k]}</b> · ${esc(d.areas[k])}</li>`).join('');
    const atraso = agoraCerebro() - S.ultimo;
    const aviso = $('aviso');
    aviso.hidden = atraso < 100 * 60;
    if (!aviso.hidden) aviso.textContent = `Sem notícias do cérebro há ${duracao(atraso)}: o PC em que ele vive pode estar desligado. O relógio abaixo continua andando, mas o diário parou em ${partes(S.ultimo).hora} de ${dataBR(partes(S.ultimo).data)}.`;
    $('atualizado').textContent = `Última linha do diário: ${partes(S.ultimo).hora} de ${dataBR(partes(S.ultimo).data)}.`;
  }

  // -- ciclo circadiano -------------------------------------------------------------------------
  function corSeg(s) {
    if (s.tipo === 'sono') return 'var(--sono)';
    if (s.tipo === 'acordar') return 'var(--dia)';
    if (s.tipo === 'livre') return 'var(--livre)';
    if (s.tipo === 'foco') return cor(s.area);
    return 'var(--hobby)';
  }
  function rotulo(s) {
    const area = s.area === 'trabalho' ? 'trabalho' : 'estudos';
    return {
      sono: 'Dormindo', acordar: 'Acordando: o que vou fazer hoje?', livre: 'Tempo livre',
      foco: s.area === 'hobby' ? `Treinando (hobby) · parte ${s.n}/${s.total}` : `${s.area === 'trabalho' ? 'Trabalhando' : 'Estudando'} · foco ${s.n}/${s.total}`,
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
    let h = '';
    for (const s of segs) {
      const a0 = ang(s.ini), a1 = ang(s.fim) - 0.004;
      if (a1 <= a0) continue;
      const atual = s === seg;
      h += `<path class="seg" d="${arco(atual ? 92 : 98, atual ? 138 : 132, a0, a1)}" fill="${corSeg(s)}" opacity="${s.tipo === 'sono' ? 0.55 : 0.95}"><title>${hhmm(s.ini)}–${hhmm(s.fim)} · ${esc(rotulo(s))}</title></path>`;
    }
    for (let k = 0; k < 24; k += 3) {
      const a = ang(k * 60);
      h += `<text x="${(150 * Math.cos(a)).toFixed(1)}" y="${(150 * Math.sin(a)).toFixed(1)}">${k}h</text>`;
    }
    const a = ang(p.minuto);
    h += `<line x1="0" y1="0" x2="${(140 * Math.cos(a)).toFixed(1)}" y2="${(140 * Math.sin(a)).toFixed(1)}" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`;
    h += `<circle r="5" fill="#fff"/><circle cx="${(140 * Math.cos(a)).toFixed(1)}" cy="${(140 * Math.sin(a)).toFixed(1)}" r="5" fill="#fff"/>`;
    h += `<circle r="62" fill="var(--bg)" stroke="var(--line)"/>`;
    h += `<text class="hora-grande" y="-12">${p.hora}</text>`;
    const ativ = dormindo ? (FASE[S.sono.fase] || 'dormindo') : seg ? rotulo(seg).split(' · ')[0].split(':')[0] : '';
    h += `<text class="ativ" y="18">${esc(ativ)}</text>`;
    h += `<text y="38">dia ${S.retrato ? S.retrato.dia : '–'}</text>`;
    $('anel').innerHTML = h;
    const leg = [['Sono', 'var(--sono)'], ['Acordar', 'var(--dia)'], ['Trabalho', 'var(--trabalho)'], ['Estudos', 'var(--estudos)'], ['Hobby (treino e pausas)', 'var(--hobby)'], ['Livre', 'var(--livre)']];
    $('legenda').innerHTML = leg.map(([n, c]) => `<span style="--c:${c}">${n}</span>`).join('');
  }
  function status() {
    const { t, p, segs, seg, dormindo } = estadoAgora();
    const prox = segs.find((s) => s.ini > p.minuto && ['foco', 'acordar', 'sono'].includes(s.tipo));
    const r = S.retrato || { neuronios: [], sinapses: [] };
    const vivos = r.neuronios.filter((n) => n.kind !== 'adr').length;
    const linhas = [
      ['Estado', dormindo ? `<span class="pilula dormindo">dormindo · ${esc(FASE[S.sono.fase] || '')}</span>` : `<span class="pilula">${esc(seg ? rotulo(seg) : '')}</span>`],
      ['Hora do cérebro', `${p.hora} de ${dataBR(p.data)} (dia ${r.dia ?? '–'})`],
      ['Próximo', prox ? `${hhmm(prox.ini)} · ${esc(rotulo(prox))}` : 'dormir'],
      ['Neurônios', `${vivos} vivos, ${r.adrs || 0} ADR${r.adrs === 1 ? '' : 's'}, ${r.sinapses.length} sinapses`],
      ['Noites dormidas', String(S.noites.length)],
    ];
    const hoje = (S.arquivos[p.data] || []).filter((l) => l.t === 'reflexao');
    if (hoje.length) {
      const pesq = hoje.filter((l) => l.pesquisa).length;
      const lim = S.cab && S.cab.orcamento ? S.cab.orcamento.pesquisas_dia : null;
      linhas.push(['Autorreflexão hoje', `${hoje.length} pergunta${hoje.length === 1 ? '' : 's'}, ${hoje.filter((l) => l.sei).length} sabia, ${pesq} pesquisa${pesq === 1 ? '' : 's'}${lim != null ? ` (limite ${lim})` : ''}`]);
    }
    const iss = (S.arquivos[p.data] || []).filter((l) => l.t === 'issue');
    if (iss.length) linhas.push(['Issues hoje', iss.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">#${l.numero}</a> ${esc(l.categoria)}`).join(' · ')]);
    const ag = S.cab && S.cab.agenda;
    if (ag) linhas.push(['Agenda', `acorda ${ag.acorda}h · trabalho ${ag.trabalho_inicio}h (${ag.trabalho_horas} h) · estudos ${ag.estudos_inicio}h (${ag.estudos_horas} h)${ag.hobby_horas ? ` · hobby ${ag.hobby_inicio}h (${ag.hobby_horas} h)` : ''} · dorme ${ag.dorme}h`]);
    const pm = S.cab && S.cab.pomodoro;
    if (pm) linhas.push(['Pomodoros', `trabalho ${pm.trabalho.foco}/${pm.trabalho.pausa} (longa ${pm.trabalho.longa} a cada ${pm.trabalho.ciclo}) · estudos ${pm.estudos.foco}/${pm.estudos.pausa} (longa ${pm.estudos.longa} a cada ${pm.estudos.ciclo})`]);
    $('status').innerHTML = linhas.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    void t;
  }

  // -- linha do tempo do dia ------------------------------------------------------------------
  const chips = (itens) => (itens && itens.length ? `<div class="chips">${itens.map((i) => {
    const n = S.textos[i.id];
    return `<span class="chip" style="--c:${cor(n ? n.area : i.chave === 'cafe' ? 'dia' : i.chave)}">${esc(i.titulo)}</span>`;
  }).join('')}</div>` : '');
  function item(l) {
    const c = (a) => `style="--c:${a}"`;
    switch (l.t) {
      case 'dia':
        if (l.evento === 'acordar') return [c('var(--dia)'), `O que vou fazer hoje? (dia ${l.n})`, `<p>${esc(l.pensamento)}</p>${chips(l.itens.filter((i) => i.chave !== 'raiz'))}`];
        if (l.evento === 'foco') return [c(cor(l.area)), l.area === 'hobby' ? 'Treino (hobby)' : `Foco de ${l.area === 'trabalho' ? 'trabalho' : 'estudos'}`,
          chips(l.itens) + l.itens.map((i) => (S.textos[i.id] && S.textos[i.id].texto ? `<p>${esc(S.textos[i.id].texto)}</p>` : '')).join('')];
        if (l.evento === 'pausa') return [c('var(--hobby)'), 'Pausa: hobby', chips(l.itens) + (l.itens[0] && S.textos[l.itens[0].id] ? `<p>${esc(S.textos[l.itens[0].id].texto)}</p>` : '')];
        return null;
      case 'issue': {
        const tipo = { bug: 'um bug', feature: 'uma feature', melhoria: 'uma melhoria', tarefa: 'uma tarefa' }[l.categoria] || 'uma issue';
        const corpo = S.textos[l.id] && S.textos[l.id].texto ? `<p>${esc(S.textos[l.id].texto.split('\n').filter((x) => x && !x.startsWith('http')).slice(0, 3).join(' ')).slice(0, 400)}</p>` : '';
        return [c('#c792ea'), `Abriu ${tipo}: issue #${l.numero}`, `<p><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.titulo)}</a></p>${corpo}`];
      }
      case 'reflexao': {
        const t = l.titulos || {};
        const pergunta = `<p><i>“${esc(l.pergunta)}”</i></p>`;
        if (l.sei) return [c(cor(l.area)), 'Autorreflexão: eu sei isso', `${pergunta}<p>Sim: ${esc(l.porque)}</p>${chips((l.fontes || []).map((i) => ({ id: i, titulo: t[i] })))}`];
        const pesq = l.pesquisa ? `<p>Não sabia (${esc(l.porque)}), então pesquisou na web e aprendeu:</p>${chips([{ id: l.pesquisa, titulo: t[l.pesquisa] }])}`
          : `<p>Não sabia (${esc(l.porque)}). ${l.sem_pesquisa ? `Não pesquisou: ${esc(l.sem_pesquisa)}.` : l.erro ? 'A pesquisa falhou.' : ''}</p>`;
        return [c('#ffb86b'), 'Autorreflexão: eu sei isso? Não', pergunta + pesq];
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
        if (l.motivo && l.motivo.startsWith('esquecido')) return [c('#ff8a7a'), 'Esqueceu (acordado à força)', chips(l.ids.map((i) => ({ id: i, titulo: l.titulos[i] })))];
        return null;
      }
      default: return null;
    }
  }
  function linhaDoTempo() {
    const dias = Object.keys(S.arquivos).sort();
    $('dias').innerHTML = dias.map((d) => `<button type="button" role="tab" data-dia="${d}" aria-selected="${d === S.dia}">${dataBR(d).slice(0, 5)}</button>`).join('');
    const ls = (S.arquivos[S.dia] || []).map((l) => [l, item(l)]).filter(([, x]) => x).reverse();
    $('linha').innerHTML = ls.length ? ls.map(([l, [st, oque, corpo]]) =>
      `<li ${st}><span class="quando">${esc(l.hora)}</span><span class="oque">${oque}</span>${corpo}</li>`).join('')
      : '<li class="vazio">Nada aconteceu ainda neste dia.</li>';
  }

  // -- sonhos ---------------------------------------------------------------------------------
  function sonhos() {
    const noites = [...S.noites];
    const feitas = new Set(noites.map((n) => n.noite));
    const atual = S.sono && S.sono.dormindo ? S.sono.noite : null;
    if (atual && !feitas.has(atual)) noites.push({ noite: atual, emCurso: true, rem: { cenas: [] } });
    if (!noites.length) { $('sonhos').innerHTML = '<p class="vazio">O cérebro ainda não dormiu nenhuma noite.</p>'; return; }
    $('sonhos').innerHTML = noites.reverse().map((n) => {
      const ev = S.sonhos[n.noite] || [];
      const inicio = ev.find((x) => !x.cena);
      const titulo = (n.rem && n.rem.titulo) || (inicio && inicio.titulo);
      const cenas = ev.filter((x) => x.cena).sort((a, b) => a.cena - b.cena);
      const quando = n.inicio ? `${partes(n.inicio).hora} de ${dataBR(partes(n.inicio).data)}` : (ev[0] ? `${ev[0].hora}` : '');
      const sorteio = ((n.rem && n.rem.sorteio) || []).slice(0, 8);
      let h = `<article class="noite"><header><h2>Noite ${n.noite}</h2><span class="sub">${n.emCurso ? '<span class="pilula dormindo">sonhando agora</span> ' : ''}${esc(quando)}${n.forcado ? ' · acordado à força' : ''}</span></header>`;
      h += titulo ? `<p>Sonhou com <b>${esc(titulo)}</b>.</p>` : `<p class="vazio">${n.emCurso ? 'Ainda no sono leve: o REM vem a 40% da noite.' : 'Não houve sonho nesta noite (nada vivido para sonhar).'}</p>`;
      h += cenas.map((x) => `<div class="cena"><span class="n">cena ${x.cena}</span><p>${esc(x.texto)}</p>${chips(x.itens)}</div>`).join('');
      if (n.rem && n.rem.interrompido) h += '<p class="perdas">O sonho foi interrompido.</p>';
      if (sorteio.length) {
        h += `<details${sorteio.some((x) => x.virou) ? ' open' : ''}><summary>Sorteio de ADR (${sorteio.filter((x) => x.virou).length} virou)</summary><table class="sorteio"><thead><tr><th>Neurônio</th><th class="num">Chance</th><th class="num">Sorte</th><th>Resultado</th></tr></thead><tbody>`
          + sorteio.map((x) => `<tr class="${x.virou ? 'virou' : ''}"><td>${esc(x.titulo)}</td><td class="num">${pct(x.chance)}</td><td class="num">${(x.sorte ?? 0).toFixed(2)}</td><td>${x.virou ? esc(x.codigo || 'ADR') : '—'}</td></tr>`).join('')
          + '</tbody></table></details>';
      }
      if (n.leve) h += `<p class="sub">Sono leve: ${n.leve.expirados + n.leve.cascata} podados, ${n.leve.enfraquecidas} sinapses enfraquecidas, ${n.leve.desfeitas} desfeitas.${n.profundo ? ` Sono profundo: ${n.profundo.fortalecidas} fortalecidas.` : ''}</p>`;
      if (n.forcado) {
        const perdas = [];
        if (n.perdidos && n.perdidos.length) perdas.push(`perdeu a chance de ADR: ${n.perdidos.map((x) => esc(x.titulo)).join(', ')}`);
        if (n.profundo_pulado) perdas.push('pulou o sono profundo');
        if (n.esquecidos && n.esquecidos.length) perdas.push(`esqueceu: ${n.esquecidos.map((x) => esc(x.titulo)).join(', ')}`);
        h += `<p class="perdas">Acordado à força: ${perdas.join('; ') || 'sem perdas'}.</p>`;
      }
      return h + '</article>';
    }).join('');
  }

  // -- grafo ----------------------------------------------------------------------------------
  const caixa = (n) => [Math.max(120, 7.4 * n.titulo.length + 48), 48];
  function limites(ns) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of ns) {
      const [w, h] = caixa(n);
      x0 = Math.min(x0, n.x - w / 2); x1 = Math.max(x1, n.x + w / 2); y0 = Math.min(y0, n.y - h / 2); y1 = Math.max(y1, n.y + h / 2);
    }
    return { x0, y0, x1, y1 };
  }
  function grafo() {
    const r = S.retrato;
    const svg = $('grafo');
    if (!r) { svg.innerHTML = ''; return; }
    const por = Object.fromEntries(r.neuronios.map((n) => [n.id, n]));
    const grupos = Object.fromEntries((r.grupos || []).map((g) => [g.id, g]));
    const membros = (gid, vistos = new Set()) => {
      if (vistos.has(gid)) return [];
      vistos.add(gid);
      return (grupos[gid] ? grupos[gid].membros : []).flatMap((m) => (por[m] ? [por[m]] : membros(m, vistos)));
    };
    const agora = agoraCerebro();
    let h = '';
    for (const g of r.grupos || []) {
      const ns = membros(g.id);
      if (!ns.length) continue;
      const b = limites(ns);
      h += `<g class="grupo"><rect x="${b.x0 - 24}" y="${b.y0 - 40}" width="${b.x1 - b.x0 + 48}" height="${b.y1 - b.y0 + 64}" rx="16"/><text x="${b.x0 - 12}" y="${b.y0 - 18}">${esc(g.titulo)}</text></g>`;
    }
    for (const [a, b, f] of r.sinapses) {
      if (!por[a] || !por[b]) continue;
      h += `<line x1="${por[a].x}" y1="${por[a].y}" x2="${por[b].x}" y2="${por[b].y}" stroke-width="${(1 + 5 * f).toFixed(1)}" opacity="${(0.35 + 0.6 * f).toFixed(2)}"/>`;
    }
    for (const n of r.neuronios) {
      const [w, hh] = caixa(n);
      const resta = n.expira ? duracao(n.expira - agora) : '∞';
      const meta = `${AREA[n.area] || n.area || ''} · Py ${pct(n.py)} · ${n.kind === 'adr' ? 'para sempre' : resta}`;
      const cls = ['no', n.kind === 'adr' ? 'adr' : '', n.hipotese ? 'hipotese' : '', S.sel === n.id ? 'sel' : ''].join(' ');
      h += `<g class="${cls}" data-id="${esc(n.id)}" transform="translate(${n.x - w / 2},${n.y - hh / 2})"><rect width="${w}" height="${hh}" rx="10" stroke="${n.kind === 'adr' ? 'var(--adr)' : cor(n.area)}"/>`
        + `<text x="14" y="17">${esc(n.titulo)}</text><text class="meta" x="14" y="35">${esc(meta)}</text></g>`;
    }
    svg.innerHTML = h;
    if (!S.view) verTudo();
    else aplicarView();
    $('grafo-info').textContent = `Retrato das ${r.hora} (dia ${r.dia}): ${r.neuronios.length} neurônios e ${r.sinapses.length} sinapses. Arraste para mover, use a roda do mouse para aproximar e clique num neurônio para ver o documento. Linhas mais grossas são sinapses mais fortes; borda tracejada é ideia de sonho.`;
    if (S.sel) painel(S.sel);
  }
  function verTudo() {
    const r = S.retrato;
    if (!r || !r.neuronios.length) return;
    const b = limites(r.neuronios);
    S.view = { x: b.x0 - 80, y: b.y0 - 80, w: b.x1 - b.x0 + 160, h: b.y1 - b.y0 + 160 };
    aplicarView();
  }
  function aplicarView() {
    const v = S.view;
    $('grafo').setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  }
  function zoom(f, cx, cy) {
    const v = S.view;
    if (!v) return;
    cx ??= v.x + v.w / 2; cy ??= v.y + v.h / 2;
    const w = Math.min(40000, Math.max(200, v.w * f)), k = w / v.w;
    S.view = { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h: v.h * k };
    aplicarView();
  }
  function ponto(e) {
    const svg = $('grafo'), r = svg.getBoundingClientRect(), v = S.view;
    const s = Math.max(v.w / r.width, v.h / r.height);
    const ox = (r.width * s - v.w) / 2, oy = (r.height * s - v.h) / 2;
    return [v.x - ox + (e.clientX - r.left) * s, v.y - oy + (e.clientY - r.top) * s, s];
  }
  function painel(id) {
    const n = S.retrato && S.retrato.neuronios.find((x) => x.id === id);
    const p = $('painel');
    if (!n) { p.hidden = true; return; }
    const t = S.textos[id];
    const pais = n.pais.map((i) => S.retrato.neuronios.find((x) => x.id === i)).filter(Boolean);
    const resta = n.expira ? duracao(n.expira - agoraCerebro()) : 'para sempre';
    p.innerHTML = `<button class="fechar" type="button" aria-label="Fechar">×</button><h3>${esc(n.titulo)}</h3>
      <dl><dt>Área</dt><dd style="color:${cor(n.area)}">${esc(AREA[n.area] || n.area || '')}${n.papel ? ` · ${esc(n.papel)}` : ''}</dd>
      <dt>Composição</dt><dd>Python ${pct(n.py)} · IA ${pct(1 - n.py)}<div class="barra" style="--py:${pct(n.py)}"></div></dd>
      <dt>Impacto</dt><dd>${pct(n.impacto)}</dd><dt>Vida</dt><dd>${resta}</dd><dt>Usos</dt><dd>${n.usos}</dd>
      ${n.adr ? `<dt>ADR</dt><dd style="color:var(--adr)">${esc(n.adr)}</dd>` : ''}
      ${pais.length ? `<dt>Nasceu de</dt><dd>${pais.map((x) => esc(x.titulo)).join(', ')}</dd>` : ''}</dl>
      ${t && t.texto ? `<div class="texto">${esc(t.texto)}</div>` : t && t.privado ? '<div class="texto">Conversa privada.</div>' : ''}`;
    p.hidden = false;
  }
  function ligarGrafo() {
    const svg = $('grafo');
    let arr = null;
    svg.addEventListener('pointerdown', (e) => {
      const no = e.target.closest('.no');
      if (no) return;
      arr = { x: e.clientX, y: e.clientY, v: { ...S.view } };
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('arrastando');
    });
    svg.addEventListener('pointermove', (e) => {
      if (!arr || !S.view) return;
      const r = svg.getBoundingClientRect(), s = Math.max(arr.v.w / r.width, arr.v.h / r.height);
      S.view = { ...arr.v, x: arr.v.x - (e.clientX - arr.x) * s, y: arr.v.y - (e.clientY - arr.y) * s };
      aplicarView();
    });
    const soltar = () => { arr = null; svg.classList.remove('arrastando'); };
    svg.addEventListener('pointerup', soltar);
    svg.addEventListener('pointercancel', soltar);
    svg.addEventListener('wheel', (e) => {
      if (!S.view) return;
      e.preventDefault();
      const [x, y] = ponto(e);
      zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, x, y);
    }, { passive: false });
    svg.addEventListener('click', (e) => {
      const no = e.target.closest('.no');
      if (!no) return;
      S.sel = no.dataset.id;
      svg.querySelectorAll('.no.sel').forEach((x) => x.classList.remove('sel'));
      no.classList.add('sel');
      painel(S.sel);
    });
    $('painel').addEventListener('click', (e) => {
      if (e.target.closest('.fechar')) { S.sel = null; $('painel').hidden = true; svg.querySelectorAll('.no.sel').forEach((x) => x.classList.remove('sel')); }
    });
    $('zoom-mais').onclick = () => zoom(1 / 1.3);
    $('zoom-menos').onclick = () => zoom(1.3);
    $('zoom-tudo').onclick = verTudo;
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
  function adrs() {
    $('adrs').innerHTML = S.adrs.length ? [...S.adrs].reverse().map((a) =>
      `<article class="adr"><h2>${esc(a.codigo)} · ${esc(a.titulo.replace(/^ADR-\d+ · /, ''))}</h2>${md(a.corpo || '')}</article>`).join('')
      : '<p class="vazio">Nenhum ADR ainda: nada marcou este cérebro para sempre (por enquanto). Os ADRs do diário carregado aparecem aqui.</p>';
  }

  // -- vistas ---------------------------------------------------------------------------------
  function desenhar() {
    topo();
    if (S.vista === 'agora') { anel(); status(); linhaDoTempo(); }
    if (S.vista === 'sonhos') sonhos();
    if (S.vista === 'cerebro') grafo();
    if (S.vista === 'adrs') adrs();
  }
  function trocarVista() {
    const v = (location.hash || '#agora').slice(1);
    S.vista = ['agora', 'sonhos', 'cerebro', 'adrs'].includes(v) ? v : 'agora';
    for (const s of document.querySelectorAll('.vista')) s.hidden = s.id !== `vista-${S.vista}`;
    for (const a of document.querySelectorAll('.site-nav a[data-vista]')) {
      if (a.dataset.vista === S.vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (S.cab) desenhar();
  }

  window.addEventListener('hashchange', trocarVista);
  $('dias').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dia]');
    if (b) { S.dia = b.dataset.dia; linhaDoTempo(); }
  });
  ligarGrafo();
  trocarVista();
  carregar(true).catch((e) => {
    $('subtitulo').textContent = 'O diário do cérebro ainda não chegou aqui.';
    $('aviso').hidden = false;
    $('aviso').textContent = `Não consegui ler o diário (${e.message}).`;
  });
  setInterval(() => carregar(false).catch(() => {}), ATUALIZAR_MS);
  setInterval(() => { if (S.cab && S.vista === 'agora') { anel(); status(); topo(); } }, 10_000);
})();
