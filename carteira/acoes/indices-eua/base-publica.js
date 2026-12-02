const ativo = document.getElementById('ativo');
const cobertura = document.getElementById('cobertura');
const pregoes = document.getElementById('pregoes');
const tabela = document.getElementById('tabela-cotacoes');
const numero = new Intl.NumberFormat('pt-BR');
const preco = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const porAtivo = new Map();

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
}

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
