/* THE BRAIN no GitHub Pages: tudo vem do diário (dados/indice.json e dados/<cérebro>/<dia>.jsonl). */
(() => {
  'use strict';

  const DIAS_CARREGADOS = 10;
  const ATUALIZAR_MS = 10_000; // recarrega o diário a cada 10 s (o GitHub Pages é estático: sem SSE)
  const AREA = {
    trabalho: 'Trabalho', estudos: 'Estudos', hobby: 'Hobby', dia: 'Dia', sono: 'Sonho', chat: 'Conversa', voce: 'Você', conhecimento: 'Conhecimento',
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
    const fila = todas().filter((l) => l.t === 'fila').pop();
    if (fila) linhas.push(['Fila de workflows', `${esc(fila.titulo)} · rodada ${fila.rodada}: ${fila.total - fila.restam} de ${fila.total} feitos`]);
    const vel = S.cab && S.cab.relogio ? S.cab.relogio.vel : 1;
    if (vel !== 1) linhas.push(['Relógio', `${vel === 2 ? '2 dias' : `${vel} dias`} do cérebro por dia real · as horas aqui são as do cérebro`]);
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
      case 'fila':
        return [c('var(--trabalho)'), `Pesquisa de mercado: ${esc(l.titulo)}`, `<p>Workflow <code>${esc(l.workflow)}</code> · fila da rodada ${l.rodada}: faltam ${l.restam} de ${l.total}.</p>`];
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

  // -- grafo orgânico (neuronios.js) ------------------------------------------------------------
  let cer3d = null;
  const ROT = { ...AREA, adr: 'ADRs' };
  window.__agoraCerebro = () => agoraCerebro();
  function grafo() {
    const r = S.retrato;
    if (!cer3d) cer3d = new window.Neuronios($('grafo'), { onSelect: (id) => { S.sel = id; if (id) painel(id); else $('painel').hidden = true; } });
    cer3d.setRetrato(r);
    if (!r) return;
    const fortes = r.sinapses.filter((x) => x[2] >= 0.5).length;
    $('grafo-info').textContent = `Retrato das ${r.hora} (dia ${r.dia}): ${r.neuronios.length} neurônios e ${r.sinapses.length} sinapses (${fortes} fortes, com mielina). `
      + 'Cada célula é um neurônio; cada axônio, uma sinapse que afina até o botão. A luz corre pelo axônio: quanto mais forte, mais pulsos no mesmo intervalo, e a célula acende quando um chega. '
      + 'Arraste para mover; com dois dedos, pinça aproxima, torcer gira e subir ou descer inclina. Toque abre o neurônio; toque duplo voa até ele.';
    // a busca e os filtros acompanham o retrato
    $('nr-lista').innerHTML = r.neuronios.map((n) => `<option value="${esc(n.titulo)}">`).join('');
    const areas = cer3d.areas().sort();
    $('nr-areas').innerHTML = areas.map((a) => `<button type="button" class="chip-area" data-area="${esc(a)}" aria-pressed="${!cer3d.ocultas.has(a)}" style="--c:${a === 'adr' ? 'var(--adr)' : cor(a)}">${esc(ROT[a] || a)}</button>`).join('');
    if (S.sel) painel(S.sel);
  }
  function painel(id) {
    const n = S.retrato && S.retrato.neuronios.find((x) => x.id === id);
    const p = $('painel');
    if (!n) { p.hidden = true; return; }
    const t = S.textos[id];
    const pais = n.pais.map((i) => S.retrato.neuronios.find((x) => x.id === i)).filter(Boolean);
    const resta = n.expira ? duracao(n.expira - agoraCerebro()) : 'para sempre';
    const viz = cer3d ? cer3d.vizinhos(id).map(([vid, f]) => [S.retrato.neuronios.find((x) => x.id === vid), f]).filter(([v]) => v) : [];
    p.innerHTML = `<button class="fechar" type="button" aria-label="Fechar">×</button><h3>${esc(n.titulo)}</h3>
      <dl><dt>Área</dt><dd style="color:${cor(n.area)}">${esc(AREA[n.area] || n.area || '')}${n.papel ? ` · ${esc(n.papel)}` : ''}</dd>
      <dt>Composição</dt><dd>Python ${pct(n.py)} · IA ${pct(1 - n.py)}<div class="barra" style="--py:${pct(n.py)}"></div></dd>
      <dt>Impacto</dt><dd>${pct(n.impacto)}</dd><dt>Vida</dt><dd>${resta}</dd><dt>Usos</dt><dd>${n.usos}</dd>
      ${n.adr ? `<dt>ADR</dt><dd style="color:var(--adr)">${esc(n.adr)}</dd>` : ''}
      ${pais.length ? `<dt>Nasceu de</dt><dd>${pais.map((x) => esc(x.titulo)).join(', ')}</dd>` : ''}</dl>
      ${viz.length ? `<div class="vizinhos"><b>Vizinhos</b>${viz.map(([v, f]) => `<button type="button" data-ir="${esc(v.id)}" style="--c:${v.kind === 'adr' ? 'var(--adr)' : cor(v.area)}"><span>${esc(v.titulo)}</span><small>${Math.round(f * 100)}%</small></button>`).join('')}</div>` : ''}
      ${t && t.texto ? `<div class="texto">${esc(t.texto)}</div>` : t && t.privado ? '<div class="texto">Conversa privada.</div>' : ''}`;
    p.hidden = false;
  }
  function ligarGrafo() {
    $('painel').addEventListener('click', (e) => {
      if (e.target.closest('.fechar')) { S.sel = null; $('painel').hidden = true; if (cer3d) cer3d.soltarFoco(); return; }
      const ir = e.target.closest('[data-ir]');
      if (ir && cer3d) cer3d.focar(ir.dataset.ir);
    });
    $('zoom-mais').onclick = () => cer3d && cer3d.zoom(1 / 1.3);
    $('zoom-menos').onclick = () => cer3d && cer3d.zoom(1.3);
    $('zoom-tudo').onclick = () => cer3d && cer3d.fit();
    $('nr-girar').onclick = () => cer3d && cer3d.girar();
    $('nr-tela').onclick = () => {
      const area = document.querySelector('.grafo-area');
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
    $('nr-busca').addEventListener('change', buscar);
    $('nr-busca').addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
    $('nr-areas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-area]');
      if (!b || !cer3d) return;
      const ocultas = new Set(cer3d.ocultas);
      if (ocultas.has(b.dataset.area)) ocultas.delete(b.dataset.area); else ocultas.add(b.dataset.area);
      cer3d.filtrar(ocultas);
      b.setAttribute('aria-pressed', String(!ocultas.has(b.dataset.area)));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.vista === 'cerebro' && cer3d && S.sel) { S.sel = null; $('painel').hidden = true; cer3d.soltarFoco(); }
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
