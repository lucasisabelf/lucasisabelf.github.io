const get = id => document.getElementById(id);
const mes = value => value ? `${value.slice(5)}/${value.slice(0, 4)}` : '';
const dia = value => `${value.slice(8, 10)}/${value.slice(5, 7)}`;
const raioX = ticker => './acoes/insiders/index.html#raiox=' + encodeURIComponent(ticker);

function preencher(id, valor, detalhe, classe = '') {
    get(id).querySelector('.big').textContent = valor;
    if (classe) get(id).querySelector('.big').classList.add(classe);
    get(id).querySelector('small').textContent = detalhe;
}

function linha(lista, ticker, link, detalhe, valor, classe = '') {
    const row = document.createElement('li');
    const nome = document.createElement(link ? 'a' : 'strong');
    const texto = document.createElement('span');
    const pequeno = document.createElement('small');
    const numeros = document.createElement('span');
    nome.textContent = ticker;
    if (link) {
        nome.href = link;
        nome.className = 'ticker';
    }
    pequeno.textContent = detalhe;
    numeros.textContent = valor;
    numeros.className = 'valor ' + classe;
    texto.append(nome, pequeno);
    row.append(texto, numeros);
    get(lista).append(row);
}

// uma coluna por posição do ranking do mês: a compra à esquerda e a venda à direita, na mesma escala
function pares(compras = [], vendas = []) {
    const max = Math.max(1, ...[...compras, ...vendas].map(row => Math.abs(row.valor)));
    for (let i = 0; i < Math.max(compras.length, vendas.length); i++) {
        const par = document.createElement('div');
        const barras = document.createElement('div');
        const rotulo = document.createElement('div');
        par.className = 'par';
        barras.className = 'par-barras';
        rotulo.className = 'par-rotulo';
        for (const [row, tipo, classe] of [[compras[i], 'compra', 'pos'], [vendas[i], 'venda', 'neg']]) {
            if (!row) continue;
            const barra = document.createElement('i');
            const link = document.createElement('a');
            barra.className = 'fundo-' + classe;
            barra.style.height = 100 * Math.abs(row.valor) / max + '%';
            link.href = raioX(row.ticker);
            link.textContent = row.ticker;
            link.title = barra.title = `${row.ticker} · ${tipo} líquida de ${reaisCompactos.format(Math.abs(row.valor))}`;
            link.setAttribute('aria-label', link.title);
            barras.append(barra);
            if (rotulo.childNodes.length) rotulo.append(' ');
            rotulo.append(link);
        }
        par.append(barras, rotulo);
        get('pares-insiders').append(par);
    }
}

function desenhar(canvas, porDia) {
    const ctx = canvas.getContext('2d');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    const estilo = getComputedStyle(canvas);
    const values = porDia.map(point => point.saldoQtd);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const x = index => 5 + index * (width - 10) / Math.max(values.length - 1, 1);
    const y = value => height - 6 - ((value - min) / (max - min || 1)) * (height - 12);
    ctx.strokeStyle = estilo.getPropertyValue('--line').trim();
    ctx.lineWidth = 1;
    for (const altura of [6, height / 2, height - 6]) {
        ctx.beginPath();
        ctx.moveTo(0, altura);
        ctx.lineTo(width, altura);
        ctx.stroke();
    }
    ctx.beginPath();
    values.forEach((value, index) => index ? ctx.lineTo(x(index), y(value)) : ctx.moveTo(x(index), y(value)));
    ctx.strokeStyle = estilo.getPropertyValue('--accent').trim();
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(values.length - 1), y(values.at(-1)), 4, 0, 7);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
}

// mostrarData (dados.js) marca com "old" o que tem 5 dias ou mais: o radar só repete essa conclusão
function radar(fontes) {
    let atrasadas = 0;
    for (const [fonte, valor] of Object.entries(fontes)) {
        const data = get('data-' + fonte);
        mostrarData(data, valor);
        const semData = !valor || Number.isNaN(Date.parse(valor));
        const atrasada = semData || data.classList.contains('old');
        if (atrasada) atrasadas++;
        const carimbo = get('carimbo-' + fonte);
        carimbo.textContent = semData ? 'sem data' : atrasada ? 'atrasado' : 'em dia';
        get('icone-' + fonte).classList.add(atrasada ? 'alerta' : 'certo');
        carimbo.hidden = false;
    }
    get('titulo-radar').textContent = !atrasadas ? 'Tudo em dia.'
        : atrasadas === 1 ? '1 fonte precisa de atenção' : `${atrasadas} fontes precisam de atenção`;
}

lerJson('./resumo.json').then(({ fiis, insiders, shorts }) => {
    radar({ fiis: fiis.atualizadoEm, insiders: insiders.atualizadoEm, shorts: shorts.atualizadoEm });

    const [primeiro] = fiis.lideres;
    preencher('kpi-fii', primeiro?.ticker ?? '-', primeiro
        ? `P/VP ${numero.format(primeiro.pvp)} · DY ${numero.format(primeiro.dy)}%` : 'Nenhum líder para os filtros padrão');
    for (const fundo of fiis.lideres) linha('lista-fiis', fundo.ticker, null, fundo.segmento,
        `P/VP ${numero.format(fundo.pvp)} · DY ${numero.format(fundo.dy)}%`);
    if (!primeiro) get('resumo-fiis').textContent = 'Nenhum líder para os filtros padrão.';

    const quando = insiders.mesMovimento ? mes(insiders.mesMovimento) : 'sem movimento';
    for (const [id, rows, classe] of [['kpi-compra', insiders.compras, 'pos'], ['kpi-venda', insiders.vendas, 'neg']]) {
        const maior = rows?.[0];
        preencher(id, maior ? reaisCompactos.format(maior.valor) : '-', maior ? `${maior.ticker} · ${quando}` : 'Sem movimento no mês', maior ? classe : '');
    }
    get('resumo-insiders').textContent = 'Insiders · compra e venda · ' + quando;
    get('resumo-insiders').title = !insiders.mesMovimento ? 'Sem movimento registrado' : 'Maiores valores do último mês com movimento'
        + (insiders.mesMaisRecente && insiders.mesMaisRecente !== insiders.mesMovimento ? ` · nada registrado em ${mes(insiders.mesMaisRecente)}` : '');
    pares(insiders.compras, insiders.vendas);

    const { ticker, serie } = shorts;
    const first = serie[0];
    const last = serie.at(-1);
    if (!last) {
        preencher('kpi-short', '-', 'Nenhuma série disponível');
        get('resumo-shorts').textContent = 'Nenhuma série disponível.';
        get('resumo-shorts').hidden = false;
        return;
    }
    const delta = first.saldoQtd ? 100 * (last.saldoQtd - first.saldoQtd) / first.saldoQtd : null;
    const summary = `${compacto.format(last.saldoQtd)} de ações vendidas a descoberto em ${dia(last.data)}`;
    preencher('kpi-short', ticker, `${compacto.format(last.saldoQtd)} de ações em ${dia(last.data)}`);
    get('titulo-shorts').textContent = `Posição vendida · ${ticker}`;
    const quantidades = serie.map(p => p.saldoQtd);
    get('saldo-shorts').textContent = compacto.format(last.saldoQtd);
    get('periodo-shorts').textContent = `De ${dia(first.data)} a ${dia(last.data)}`;
    get('variacao-shorts').textContent = delta === null ? 'sem variação' :
        `${delta > 0 ? '▲ ' : delta < 0 ? '▼ ' : ''}${numero.format(Math.abs(delta))}%`;
    get('legenda-shorts').hidden = false;
    get('link-raiox').href = raioX(ticker);
    get('link-raiox').title = `Abrir o Raio-X de ${ticker}`;
    const canvas = get('grafico-shorts');
    canvas.setAttribute('aria-label', `${ticker}: ${summary}. ${get('periodo-shorts').textContent}, ${get('variacao-shorts').textContent}. Escala: ${compacto.format(Math.min(...quantidades))} a ${compacto.format(Math.max(...quantidades))} ações.`);
    canvas.title = canvas.getAttribute('aria-label');
    const porDia = [...new Map(serie.map(ponto => [ponto.data, ponto])).values()]; // a fonte repete alguns dias
    canvas.hidden = false;
    desenhar(canvas, porDia);
    new ResizeObserver(() => desenhar(canvas, porDia)).observe(canvas);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => desenhar(canvas, porDia));
}).catch(() => {
    radar({ fiis: null, insiders: null, shorts: null });
    for (const id of ['kpi-fii', 'kpi-compra', 'kpi-venda', 'kpi-short']) preencher(id, '-', 'Indisponível');
    for (const fonte of ['fiis', 'insiders', 'shorts']) {
        get('resumo-' + fonte).hidden = false;
        get('resumo-' + fonte).textContent = location.protocol === 'file:'
            ? 'Abra pelo servidor local para carregar os números.' : 'Números indisponíveis.';
    }
});
