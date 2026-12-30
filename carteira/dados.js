const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const reaisCompactos = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
const fuso = 'America/Sao_Paulo';

async function lerJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

// curta: só dia e mês, com a data inteira na dica
function mostrarData(elemento, valor, prefixo = '', curta = false) {
    const data = new Date(valor ?? NaN);
    if (!Number.isFinite(data.getTime())) {
        elemento.textContent = prefixo + 'Data indisponível';
        return;
    }
    const dias = Math.max(0, Math.floor((Date.now() - data.getTime()) / 86400000));
    const time = document.createElement('time');
    time.dateTime = data.toISOString();
    const inteira = data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: fuso });
    time.textContent = curta ? inteira.slice(0, 5) : inteira;
    time.title = inteira;
    elemento.replaceChildren(prefixo, time, dias ? ` · há ${dias} ${dias === 1 ? 'dia' : 'dias'}` : '');
    elemento.classList.toggle('old', dias >= 5);
}

// no celular a faixa de abas rola: deixa a aba atual inteira à vista
function mostrarAbaAtual() {
    const aba = document.querySelector('.site-nav [aria-current="page"]');
    if (aba) aba.parentElement.scrollLeft = aba.offsetLeft - (aba.parentElement.clientWidth - aba.offsetWidth) / 2;
}
mostrarAbaAtual();
document.fonts?.ready.then(mostrarAbaAtual);
