const ativo = document.getElementById('ativo');
const cobertura = document.getElementById('cobertura');
const pregoes = document.getElementById('pregoes');
const tabela = document.getElementById('tabela-cotacoes');
const graficos = document.getElementById('graficos-cotacoes');
const graficoPreco = document.getElementById('grafico-preco');
const graficoVolume = document.getElementById('grafico-volume');
const numero = new Intl.NumberFormat('pt-BR');
const preco = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const porAtivo = new Map();
const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact' });

function desenharSerie(canvas, registros, coluna, rotulo, barras) {
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 100 || height < 80) return;
    const escala = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * escala);
    canvas.height = Math.round(height * escala);
    const ctx = canvas.getContext('2d');
    ctx.scale(escala, escala);
    const estilo = getComputedStyle(canvas);
    const valores = registros.map(registro => registro[coluna]);
    const datas = registros.map(registro => Date.parse(registro[0]));
    const minimo = barras ? 0 : Math.min(...valores);
    const maximo = Math.max(...valores);
    const amplitude = maximo - minimo || 1;
    const largura = width - 66;
    const base = height - 26;
    const x = instante => 56 + largura * (instante - datas[0]) / (datas.at(-1) - datas[0] || 1);
    const y = valor => base - (base - 14) * (valor - minimo) / amplitude;
    const formatar = barras ? compacto : preco;
    ctx.font = '12px system-ui';
    ctx.fillStyle = estilo.getPropertyValue('--muted');
    ctx.strokeStyle = estilo.getPropertyValue('--line');
    for (let passo = 0; passo <= 4; passo++) {
        const valor = minimo + amplitude * passo / 4;
        ctx.beginPath();
        ctx.moveTo(56, y(valor));
        ctx.lineTo(width - 10, y(valor));
        ctx.stroke();
        ctx.fillText(formatar.format(valor), 0, y(valor) + 4);
    }
    ctx.fillText(dia.format(datas[0]), 56, height - 6);
    ctx.textAlign = 'right';
    ctx.fillText(dia.format(datas.at(-1)), width - 10, height - 6);
    const cor = estilo.getPropertyValue('--accent');
    ctx.strokeStyle = cor;
    ctx.fillStyle = cor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    valores.forEach((valor, i) => {
        const posicao = x(datas[i]);
        if (barras) ctx.fillRect(posicao, y(valor), Math.max(1, largura / valores.length), base - y(valor));
        else if (i === 0) ctx.moveTo(posicao, y(valor));
        else ctx.lineTo(posicao, y(valor));
    });
    ctx.stroke();
    canvas.setAttribute('aria-label', `${rotulo} de ${ativo.value}, ${registros.length} pregões. Primeiro valor ${formatar.format(valores[0])}. Último valor ${formatar.format(valores.at(-1))}.`);
}

function desenharCotacoes() {
    const registros = porAtivo.get(ativo.value);
    if (!registros) return;
    desenharSerie(graficoPreco, registros, 2, 'Fechamento ajustado em dólares', false);
    desenharSerie(graficoVolume, registros, 3, 'Volume diário em ações', true);
}

function mostrarPregoes() {
    const registros = porAtivo.get(ativo.value);
    const primeiro = dia.format(new Date(registros[0][0]));
    const ultimo = dia.format(new Date(registros.at(-1)[0]));
    cobertura.textContent = `${ativo.value} · ${numero.format(registros.length)} observações de ${primeiro} a ${ultimo}`;
    pregoes.replaceChildren();
    for (const [data, , fechamento, volume] of registros.slice(-10).reverse()) {
        const linha = pregoes.insertRow();
        linha.insertCell().textContent = dia.format(new Date(data));
        linha.insertCell().textContent = preco.format(fechamento);
        linha.insertCell().textContent = numero.format(volume);
    }
    tabela.hidden = false;
    graficos.hidden = false;
    desenharCotacoes();
}

window.addEventListener('resize', desenharCotacoes);

fetch('../../dados/historico-eua/cotacoes-piloto.json')
    .then(resposta => {
        if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
        return resposta.json();
    })
    .then(({ bars }) => {
        for (const registro of bars) {
            const ticker = registro[1];
            if (!porAtivo.has(ticker)) porAtivo.set(ticker, []);
            porAtivo.get(ticker).push(registro);
        }
        if (!porAtivo.size) throw new Error('Sem cotações');
        for (const ticker of [...porAtivo.keys()].sort()) {
            porAtivo.get(ticker).sort((a, b) => a[0].localeCompare(b[0]));
            ativo.add(new Option(ticker, ticker));
        }
        ativo.addEventListener('change', mostrarPregoes);
        ativo.disabled = false;
        mostrarPregoes();
    })
    .catch(() => {
        cobertura.textContent = 'As cotações estão temporariamente indisponíveis. Os arquivos da base estão abaixo.';
    });
