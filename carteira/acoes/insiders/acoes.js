var dadosGlobaisCompletos = []; // tudo, sem filtro de índice
    var dadosGlobais = []; // dadosGlobaisCompletos após o filtro de índice — é isso que todos os views usam
    var opcoesInteiro = { maximumFractionDigits: 0 };
    var opcoesDecimal = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

    function celula(texto, classe) {
        var td = document.createElement('td');
        td.textContent = texto;
        if (classe) td.className = classe;
        return td;
    }

    // o código do ativo leva ao Raio-X em qualquer tabela
    function celulaTicker(ticker) {
        var td = document.createElement('td');
        td.appendChild(linkRaioX(ticker));
        return td;
    }

    // tipo: 'pos', 'neg' ou 'neutro'
    function celulaCarimbo(texto, tipo) {
        var td = document.createElement('td');
        var selo = document.createElement('span');
        selo.className = 'stamp ' + tipo;
        selo.textContent = texto;
        td.appendChild(selo);
        return td;
    }

    function linkRaioX(ticker) {
        var link = document.createElement('a');
        link.className = 'ticker';
        link.href = '#raiox=' + encodeURIComponent(ticker);
        link.textContent = ticker;
        return link;
    }

    function formatarData(iso) {
        return iso ? iso.split('-').reverse().join('/') : '-';
    }

    const dataMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    function formatarMes(iso) {
        return iso ? dataMes.format(new Date(iso + 'T00:00:00Z')).replace('. de ', '/').replace(' de ', '/') : '-';
    }

    function classeSinal(valor) {
        return valor > 0 ? 'pos' : (valor < 0 ? 'neg' : 'neutro');
    }

    // ---------- Troca de view ----------
    const TITULOS = {
        shorts: ['Shorts', 'Posições vendidas a descoberto em ações do IBOV e Small Cap.'],
        raiox: ['Raio-X', 'Insiders e posição vendida de um ativo na mesma linha do tempo.'],
        acoes: ['Ações', 'Compras e vendas de insiders em ações do IBOV e Small Cap.'],
    };

    function trocarView(view) {
        const aba = TITULOS[view] ? view : 'acoes';
        document.getElementById('titulo-pagina').textContent = TITULOS[aba][0];
        document.getElementById('subtitulo-pagina').textContent = TITULOS[aba][1];
        document.title = TITULOS[aba][0] + ' | Carteira';
        document.querySelectorAll('.site-nav a').forEach(link => {
            if (link.dataset.aba === aba) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        document.getElementById('filtro-global').hidden = aba !== 'acoes';
        document.querySelectorAll('.tab-btn').forEach(function (btn) {
            var selected = btn.dataset.view === view;
            btn.classList.toggle('ativo', selected);
            btn.setAttribute('aria-pressed', String(selected));
        });
        document.querySelectorAll('.secao').forEach(function (secao) {
            secao.classList.toggle('oculto', secao.id !== 'secao-' + view);
        });
        // as abas internas ficam no topo da folha aberta; no painel sobra só o índice, junto do gráfico que ele filtra
        document.getElementById('abas-acoes').hidden = aba !== 'acoes' || view === 'painel';
        if (aba === 'acoes') {
            const secao = document.getElementById('secao-' + view);
            const folha = secao.matches('.sheet') ? secao : secao.querySelector('.sheet');
            const barra = document.querySelector('.barra-acoes');
            if (view === 'painel') document.getElementById('carregar-quadrantes').before(barra);
            else folha.prepend(barra);
        }
        mostrarAbaAtual();
        // no celular a fileira rola: começa na aba anterior, inteira, para mostrar que há caminho de volta
        const botoes = [...document.querySelectorAll('.tab-btn[data-view]')];
        const anterior = botoes[Math.max(0, botoes.findIndex(btn => btn.dataset.view === view) - 1)];
        const fileira = document.querySelector('.barra-acoes');
        fileira.scrollLeft = view === 'painel' ? 0 : anterior.offsetLeft - fileira.offsetLeft;
        if (view === 'shorts') carregarShortsSeAindaNao();
        if (view === 'ranking') {
            const direcao = location.hash.split('=')[1];
            if (direcao === 'compra' || direcao === 'venda') document.getElementById('rankingDirecao').value = direcao;
            renderizarRanking();
        }
        if (['score', 'convergencia', 'divergencia', 'squeeze', 'raiox'].indexOf(view) !== -1) carregarCorrelacaoSeAindaNao();
    }

    document.querySelectorAll('.tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            if (location.hash === '#' + btn.dataset.view) trocarView(btn.dataset.view);
            else location.hash = btn.dataset.view;
        });
    });

    function atualizarPeriodoCustomizado(prefixo) {
        var valor = document.getElementById(prefixo + 'Periodo').value;
        document.getElementById(prefixo + 'Customizado').style.display = valor === 'custom' ? 'flex' : 'none';
    }

    // devolve { min: 'yyyy-MM-dd'|null, max: 'yyyy-MM-dd'|null }
    function calcularIntervalo(prefixo) {
        var periodo = document.getElementById(prefixo + 'Periodo').value;
        if (periodo === 'tudo') return { min: null, max: null };
        if (periodo === 'custom') {
            return {
                min: document.getElementById(prefixo + 'DataMin').value || null,
                max: document.getElementById(prefixo + 'DataMax').value || null,
            };
        }
        var meses = parseInt(periodo, 10);
        var hoje = new Date();
        var limite = new Date(hoje.getFullYear(), hoje.getMonth() - meses, hoje.getDate());
        return { min: limite.toISOString().slice(0, 10), max: null };
    }

    // ---------- View: Tabela completa ----------
    function renderizarLinhas(dados) {
        var corpo = document.getElementById('corpoInsiders');
        var frag = document.createDocumentFragment();

        dados.forEach(function (m) {
            var tipo = m.quantidade > 0 ? 'compra' : (m.quantidade < 0 ? 'venda' : 'neutro');
            var tr = document.createElement('tr');
            tr.setAttribute('data-ticker', m.ticker);
            tr.setAttribute('data-tipo', tipo);
            tr.setAttribute('data-data', m.data);

            var sinal = classeSinal(m.quantidade);
            var ativo = celulaTicker(m.ticker);
            if (tipo !== 'neutro') {
                var icone = document.createElement('i');
                icone.className = 'icone ' + (tipo === 'compra' ? 'entra' : 'sai');
                ativo.prepend(icone);
            }
            tr.appendChild(celula(formatarMes(m.data), 'data'));
            tr.appendChild(ativo);
            tr.appendChild(celulaCarimbo({ compra: 'Compra', venda: 'Venda', neutro: 'Parado' }[tipo], sinal));
            tr.appendChild(celula(m.quantidade.toLocaleString('pt-BR', opcoesInteiro), sinal));
            tr.appendChild(celula(m.precoMedio === 0 ? '-' : m.precoMedio.toLocaleString('pt-BR', opcoesDecimal)));
            tr.appendChild(celula(reaisCompactos.format(m.valor), classeSinal(m.valor)));

            frag.appendChild(tr);
        });

        corpo.appendChild(frag);
    }

    // o quadro "Período e ordem" conta no próprio rótulo o que foi mudado
    function resumirTabela() {
        var min = document.getElementById('dataMin').value;
        var max = document.getElementById('dataMax').value;
        var campo = document.getElementById('ordenarCampo').value;
        var direcao = document.getElementById('ordenarDirecao').value;
        var partes = [];
        if (min || max) partes.push((min ? 'de ' + formatarData(min) : '') + (min && max ? ' ' : '') + (max ? 'até ' + formatarData(max) : ''));
        if (campo !== 'ticker' || direcao !== 'asc') partes.push('por ' + campo + (direcao === 'asc' ? ', crescente' : ', decrescente'));
        document.getElementById('resumo-tabela').textContent = partes.join(' · ') || 'Período e ordem';
    }

    document.addEventListener('click', function (evento) {
        var ajustes = document.getElementById('ajustes-tabela');
        if (!ajustes.contains(evento.target)) ajustes.open = false;
    });

    function aplicarFiltros() {
        resumirTabela();
        var ticker = document.getElementById('ticker').value;
        var tipo = document.getElementById('tipo').value;
        var dataMin = document.getElementById('dataMin').value;
        var dataMax = document.getElementById('dataMax').value;
        var linhas = document.querySelectorAll('#tabelaInsiders tbody tr');
        var visiveis = 0;

        linhas.forEach(function (linha) {
            var data = linha.getAttribute('data-data');

            var ok = true;
            if (ticker && linha.getAttribute('data-ticker') !== ticker) ok = false;
            var tipoLinha = linha.dataset.tipo;
            if (tipo === 'movimento' ? tipoLinha === 'neutro' : tipo && tipoLinha !== tipo) ok = false;
            if (dataMin && data < dataMin) ok = false;
            if (dataMax && data > dataMax) ok = false;

            linha.classList.toggle('oculto', !ok);
            if (ok) visiveis++;
        });

        document.getElementById('contador').textContent = visiveis + ' de ' + linhas.length + ' movimentos';
    }

    // Reordena as <tr> já existentes (não recria) — filtro continua funcionando
    // normalmente depois, já que é baseado em atributo, não em posição no DOM.
    function ordenarTabela() {
        resumirTabela();
        var campo = document.getElementById('ordenarCampo').value;
        var direcao = document.getElementById('ordenarDirecao').value;
        var corpo = document.getElementById('corpoInsiders');
        var linhas = Array.prototype.slice.call(corpo.children);

        linhas.sort(function (a, b) {
            var va = a.getAttribute('data-' + campo);
            var vb = b.getAttribute('data-' + campo);
            if (va < vb) return direcao === 'asc' ? -1 : 1;
            if (va > vb) return direcao === 'asc' ? 1 : -1;
            return 0;
        });

        linhas.forEach(function (linha) { corpo.appendChild(linha); });
    }

    // ---------- Agregação compartilhada (Ranking + Atividade) ----------
    function agruparPorTicker(dados, dataMin, dataMax) {
        var mapa = {};
        dados.forEach(function (m) {
            if (dataMin && m.data < dataMin) return;
            if (dataMax && m.data > dataMax) return;

            if (!mapa[m.ticker]) {
                mapa[m.ticker] = { ticker: m.ticker, valorLiquido: 0, quantidadeLiquida: 0, mesesCompra: 0, mesesVenda: 0, ultimoMovimento: null };
            }
            var g = mapa[m.ticker];
            g.valorLiquido += m.valor;
            g.quantidadeLiquida += m.quantidade;
            if (m.quantidade > 0) g.mesesCompra++;
            else if (m.quantidade < 0) g.mesesVenda++;
            if (m.quantidade !== 0 && (!g.ultimoMovimento || m.data > g.ultimoMovimento)) g.ultimoMovimento = m.data;
        });
        return Object.keys(mapa).map(function (t) { return mapa[t]; });
    }

    // ---------- View: Ranking ----------
    function renderizarRanking() {
        var intervalo = calcularIntervalo('ranking');
        var metrica = document.getElementById('rankingMetrica').value;
        var direcao = document.getElementById('rankingDirecao').value;
        var topN = parseInt(document.getElementById('rankingTopN').value, 10) || 10;
        var campo = metrica === 'valor' ? 'valorLiquido' : 'quantidadeLiquida';

        var grupos = agruparPorTicker(dadosGlobais, intervalo.min, intervalo.max);
        var filtrados = grupos.filter(function (g) {
            return direcao === 'compra' ? g[campo] > 0 : g[campo] < 0;
        });
        filtrados.sort(function (a, b) {
            return direcao === 'compra' ? b[campo] - a[campo] : a[campo] - b[campo];
        });
        var top = filtrados.slice(0, topN);
        renderizarBarrasRanking(top.slice(0, 10), campo, direcao);

        var corpo = document.getElementById('corpoRanking');
        corpo.replaceChildren();
        top.forEach(function (g, i) {
            var tr = document.createElement('tr');
            var classe = classeSinal(g.valorLiquido);
            tr.appendChild(celula(i + 1, 'ordem'));
            tr.appendChild(celulaTicker(g.ticker));
            tr.appendChild(celula(g.valorLiquido.toLocaleString('pt-BR', opcoesInteiro), classe));
            tr.appendChild(celula(g.quantidadeLiquida.toLocaleString('pt-BR', opcoesInteiro), classe));
            tr.appendChild(celula(g.mesesCompra));
            tr.appendChild(celula(g.mesesVenda));
            tr.appendChild(celula(formatarMes(g.ultimoMovimento)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorRanking').textContent = top.length + ' de ' + filtrados.length +
            ' tickers com ' + (direcao === 'compra' ? 'compra líquida' : 'venda líquida') + ' no período';
    }

    // ---------- View: Sequências ----------
    function calcularSequencias(dados, direcao) {
        var porTicker = {};
        dados.forEach(function (m) {
            if (!porTicker[m.ticker]) porTicker[m.ticker] = [];
            porTicker[m.ticker].push(m);
        });

        var sinalAlvo = direcao === 'compra' ? 1 : -1;
        var resultado = [];

        Object.keys(porTicker).forEach(function (ticker) {
            var linhas = porTicker[ticker].slice().sort(function (a, b) {
                return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0);
            });

            var count = 0, valorAcumulado = 0, dataInicio = null, dataFim = null;
            for (var i = linhas.length - 1; i >= 0; i--) {
                var m = linhas[i];
                var sinal = m.quantidade > 0 ? 1 : (m.quantidade < 0 ? -1 : 0);
                if (sinal !== sinalAlvo) break;
                if (dataFim === null) dataFim = m.data;
                dataInicio = m.data;
                valorAcumulado += m.valor;
                count++;
            }

            if (count > 0) {
                resultado.push({ ticker: ticker, meses: count, desde: dataInicio, ate: dataFim, valorAcumulado: valorAcumulado });
            }
        });

        resultado.sort(function (a, b) { return b.meses - a.meses; });
        return resultado;
    }

    function renderizarSequencias() {
        var direcao = document.getElementById('sequenciaDirecao').value;
        var topN = parseInt(document.getElementById('sequenciaTopN').value, 10) || 10;
        var todas = calcularSequencias(dadosGlobais, direcao);
        var top = todas.slice(0, topN);

        var corpo = document.getElementById('corpoSequencias');
        corpo.replaceChildren();
        top.forEach(function (s, i) {
            var tr = document.createElement('tr');
            var classe = direcao === 'compra' ? 'pos' : 'neg';
            tr.appendChild(celula(i + 1, 'ordem'));
            tr.appendChild(celulaTicker(s.ticker));
            tr.appendChild(celula(s.meses, classe));
            tr.appendChild(celula(formatarData(s.desde)));
            tr.appendChild(celula(formatarData(s.ate)));
            tr.appendChild(celula(s.valorAcumulado.toLocaleString('pt-BR', opcoesInteiro), classe));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorSequencias').textContent = top.length + ' de ' + todas.length +
            ' tickers com sequência ativa de ' + (direcao === 'compra' ? 'compra' : 'venda');
    }

    // ---------- View: Reversões (janela fixa 3+3 meses) ----------
    function calcularReversoes(dados) {
        var porTicker = {};
        dados.forEach(function (m) {
            if (!porTicker[m.ticker]) porTicker[m.ticker] = [];
            porTicker[m.ticker].push(m);
        });

        var resultado = [];
        Object.keys(porTicker).forEach(function (ticker) {
            var linhas = porTicker[ticker].slice().sort(function (a, b) {
                return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0);
            });
            if (linhas.length < 6) return;

            var recentes = linhas.slice(linhas.length - 3);
            var anteriores = linhas.slice(linhas.length - 6, linhas.length - 3);
            var valorRecente = recentes.reduce(function (s, m) { return s + m.valor; }, 0);
            var valorAnterior = anteriores.reduce(function (s, m) { return s + m.valor; }, 0);

            if (valorRecente === 0 || valorAnterior === 0) return;
            var sinalRecente = valorRecente > 0 ? 1 : -1;
            var sinalAnterior = valorAnterior > 0 ? 1 : -1;
            if (sinalRecente === sinalAnterior) return;

            resultado.push({
                ticker: ticker,
                direcao: sinalAnterior < 0 ? 'venda-compra' : 'compra-venda',
                valorAnterior: valorAnterior,
                valorRecente: valorRecente,
            });
        });

        resultado.sort(function (a, b) { return Math.abs(b.valorRecente) - Math.abs(a.valorRecente); });
        return resultado;
    }

    function renderizarReversoes() {
        var direcaoFiltro = document.getElementById('reversaoDirecao').value;
        var topN = parseInt(document.getElementById('reversaoTopN').value, 10) || 10;
        var todas = calcularReversoes(dadosGlobais);
        if (direcaoFiltro) todas = todas.filter(function (r) { return r.direcao === direcaoFiltro; });
        var top = todas.slice(0, topN);

        var corpo = document.getElementById('corpoReversoes');
        corpo.replaceChildren();
        top.forEach(function (r) {
            var tr = document.createElement('tr');
            var rotulo = r.direcao === 'venda-compra' ? 'Venda → Compra' : 'Compra → Venda';
            tr.appendChild(celulaTicker(r.ticker));
            tr.appendChild(celulaCarimbo(rotulo, r.direcao === 'venda-compra' ? 'pos' : 'neg'));
            tr.appendChild(celula(r.valorAnterior.toLocaleString('pt-BR', opcoesInteiro), classeSinal(r.valorAnterior)));
            tr.appendChild(celula(r.valorRecente.toLocaleString('pt-BR', opcoesInteiro), classeSinal(r.valorRecente)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorReversoes').textContent = top.length + ' de ' + todas.length + ' tickers com reversão de tendência';
    }

    // ---------- View: Atividade ----------
    function renderizarAtividade() {
        var intervalo = calcularIntervalo('atividade');
        var topN = parseInt(document.getElementById('atividadeTopN').value, 10) || 10;

        var grupos = agruparPorTicker(dadosGlobais, intervalo.min, intervalo.max);
        grupos.forEach(function (g) { g.totalMeses = g.mesesCompra + g.mesesVenda; });
        var comMovimento = grupos.filter(function (g) { return g.totalMeses > 0; });
        comMovimento.sort(function (a, b) { return b.totalMeses - a.totalMeses; });
        var top = comMovimento.slice(0, topN);

        var corpo = document.getElementById('corpoAtividade');
        corpo.replaceChildren();
        top.forEach(function (g, i) {
            var tr = document.createElement('tr');
            tr.appendChild(celula(i + 1, 'ordem'));
            tr.appendChild(celulaTicker(g.ticker));
            tr.appendChild(celula(g.totalMeses));
            tr.appendChild(celula(g.mesesCompra));
            tr.appendChild(celula(g.mesesVenda));
            tr.appendChild(celula(g.valorLiquido.toLocaleString('pt-BR', opcoesInteiro), classeSinal(g.valorLiquido)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorAtividade').textContent = top.length + ' de ' + comMovimento.length + ' tickers com movimento no período';
    }

    // ---------- Filtro global de índice (afeta todos os views) ----------
    function aplicarFiltroIndice() {
        var indice = document.getElementById('filtroIndice').value;
        dadosGlobais = indice
            ? dadosGlobaisCompletos.filter(function (m) { return m.indices.indexOf(indice) !== -1; })
            : dadosGlobaisCompletos;

        document.getElementById('corpoInsiders').replaceChildren();
        renderizarLinhas(dadosGlobais);
        ordenarTabela(); // reaplica a ordenação escolhida (renderizarLinhas volta pra ordem original)
        aplicarFiltros();
        renderizarRanking();
        renderizarSequencias();
        renderizarReversoes();
        renderizarAtividade();
        if (document.getElementById('carregar-quadrantes').hidden) renderizarQuadrantes();
    }

    // Promise exposta (não só fire-and-forget) — as views de correlação mais
    // abaixo precisam saber quando os insiders terminaram de carregar, em paralelo
    // com os shorts (ver garantirShortsCarregando/carregarCorrelacaoSeAindaNao).
    var insidersPromise = lerJson('./insiders.json')
        .then(function (dados) {
            dadosGlobaisCompletos = dados;
            aplicarFiltroIndice();
        })
        .catch(function (erro) {
            document.getElementById('contador').textContent = 'Erro ao carregar insiders.json: ' + erro;
        });

    // ---------- Shorts (aba independente, dado carregado sob demanda) ----------
    for (const [fonte, arquivo, prefixo] of [['insiders', 'insiders-meta.json', 'Insiders '], ['shorts', 'shorts-meta.json', 'shorts ']]) {
        lerJson('./' + arquivo).then(meta => mostrarData(document.getElementById(fonte + '-data'), meta.atualizadoEm, prefixo, true))
            .catch(() => mostrarData(document.getElementById(fonte + '-data'), null, prefixo));
    }

    var dadosShorts = [];
    var shortsAtualizadoEm = null;
    var shortsCarregado = false;
    var shortsPollIniciado = false;
    var shortsPromise = null;

    function buscarShorts(versao) {
        document.getElementById('shortsMeta').textContent = 'Carregando dados de shorts...';
        shortsPromise = (versao ? Promise.resolve(versao) : lerJson('./shorts-meta.json', { cache: 'no-cache' })
            .then(meta => meta.atualizadoEm).catch(() => null))
            .then(data => lerJson(data ? './shorts.json?v=' + encodeURIComponent(data) : './shorts.json'))
            .then(function (payload) {
                dadosShorts = payload.pontos || [];
                shortsAtualizadoEm = payload.atualizadoEm || null;
                shortsCarregado = true;
                popularTickersShorts();
                renderizarShorts();
                document.getElementById('shortsMeta').textContent = ''; // a data já está no topo da página
                mostrarData(document.getElementById('shorts-data'), shortsAtualizadoEm, 'shorts ', true);
                if (correlacaoIniciada) carregarCorrelacaoSeAindaNao();
            })
            .catch(function (erro) {
                document.getElementById('shortsMeta').textContent = 'Ainda não há dados de shorts publicados (' + erro + ').';
            }).finally(() => { shortsPromise = null; });
        return shortsPromise;
    }

    // Busca só o arquivo pequeno (shorts-meta.json) pra saber se o shorts.json
    // grande mudou desde a última carga — evita re-baixar/re-parsear o payload
    // inteiro e re-renderizar a tabela toda a cada poll sem necessidade.
    function verificarAtualizacaoShorts() {
        if (shortsPromise) return;
        lerJson('./shorts-meta.json', { cache: 'no-cache' })
            .then(function (meta) {
                if (meta.atualizadoEm && meta.atualizadoEm !== shortsAtualizadoEm) buscarShorts(meta.atualizadoEm);
            })
            .catch(function () { /* falha silenciosa — o próximo poll tenta de novo */ });
    }

    // Garante que a carga de shorts esteja em andamento (ou já concluída) e devolve
    // a promise correspondente — usado tanto pela aba Shorts quanto pelas views de
    // correlação, que precisam esperar essa mesma carga.
    function garantirShortsCarregando() {
        if (!shortsCarregado && !shortsPromise) buscarShorts();
        if (!shortsPollIniciado) {
            shortsPollIniciado = true;
            setInterval(verificarAtualizacaoShorts, 5 * 60 * 1000);
        }
        return shortsPromise || Promise.resolve();
    }

    function carregarShortsSeAindaNao() {
        garantirShortsCarregando();
    }

    function popularTickersShorts() {
        var select = document.getElementById('shortsTicker');
        var atual = select.value;
        var tickers = Array.from(new Set(dadosShorts.map(function (p) { return p.ticker; }))).sort();
        select.replaceChildren(new Option('Todos os tickers', ''));
        tickers.forEach(function (t) {
            var opt = document.createElement('option');
            opt.value = t;
            opt.textContent = t;
            select.appendChild(opt);
        });
        select.value = atual;
    }

    // Agrega a série bruta (um ponto por dia por ticker) num resumo por ticker:
    // ponto mais recente + variação semanal/mensal (~5/~21 pregões atrás, aproximação
    // por posição no array já que a fonte não marca fins de semana/feriados) + P/L
    // Short — mesmo princípio das outras views: dado bruto do servidor, métrica
    // calculada aqui no cliente.
    function calcularResumoShorts(dados) {
        var porTicker = {};
        dados.forEach(function (p) {
            if (!porTicker[p.ticker]) porTicker[p.ticker] = [];
            porTicker[p.ticker].push(p);
        });

        var resumo = [];
        Object.keys(porTicker).forEach(function (ticker) {
            var pontos = porTicker[ticker].slice().sort(function (a, b) {
                return a.data < b.data ? 1 : (a.data > b.data ? -1 : 0);
            });
            var atual = pontos[0];
            var semanal = pontos[5] || null;
            var mensal = pontos[21] || null;

            resumo.push({
                ticker: ticker,
                indices: atual.indices || [],
                data: atual.data,
                saldoQtd: atual.saldoQtd,
                precoMedio: atual.precoMedio,
                saldoValor: atual.saldoValor,
                taxaTomadorMed: atual.taxaTomadorMed,
                close: atual.close,
                varSemanal: semanal?.saldoValor ? (atual.saldoValor - semanal.saldoValor) / semanal.saldoValor * 100 : null,
                varMensal: mensal?.saldoValor ? (atual.saldoValor - mensal.saldoValor) / mensal.saldoValor * 100 : null,
                plShort: atual.precoMedio ? (atual.precoMedio - atual.close) / atual.precoMedio * 100 : null,
            });
        });

        return resumo;
    }

    function renderizarShorts() {
        if (!shortsCarregado) return;

        var tickerFiltro = document.getElementById('shortsTicker').value;
        var indiceFiltro = document.getElementById('shortsIndice').value;
        var campo = document.getElementById('shortsOrdenarCampo').value;
        var direcao = document.getElementById('shortsOrdenarDirecao').value;

        var resumo = calcularResumoShorts(dadosShorts);
        var filtrado = resumo.filter(function (r) {
            if (tickerFiltro && r.ticker !== tickerFiltro) return false;
            if (indiceFiltro && r.indices.indexOf(indiceFiltro) === -1) return false;
            return true;
        });

        renderizarGraficosShorts(filtrado);
        renderizarResumoShorts(filtrado);
        filtrado.sort(function (a, b) {
            var va = a[campo], vb = b[campo];
            if (va === null || va === undefined) va = -Infinity;
            if (vb === null || vb === undefined) vb = -Infinity;
            if (va < vb) return direcao === 'asc' ? -1 : 1;
            if (va > vb) return direcao === 'asc' ? 1 : -1;
            return 0;
        });

        var corpo = document.getElementById('corpoShorts');
        corpo.replaceChildren();
        filtrado.forEach(function (r) {
            var tr = document.createElement('tr');
            tr.appendChild(celulaTicker(r.ticker));
            tr.appendChild(celula(formatarData(r.data), 'data'));
            tr.appendChild(celula(r.saldoQtd.toLocaleString('pt-BR', opcoesInteiro)));
            tr.appendChild(celula(r.precoMedio.toLocaleString('pt-BR', opcoesDecimal)));
            tr.appendChild(celula(r.saldoValor.toLocaleString('pt-BR', opcoesInteiro)));
            tr.appendChild(celula((r.taxaTomadorMed * 100).toLocaleString('pt-BR', opcoesDecimal)));
            tr.appendChild(celula(r.close.toLocaleString('pt-BR', opcoesDecimal)));
            tr.appendChild(celula(r.varSemanal === null ? '-' : r.varSemanal.toLocaleString('pt-BR', opcoesDecimal), classeSinal(r.varSemanal)));
            tr.appendChild(celula(r.varMensal === null ? '-' : r.varMensal.toLocaleString('pt-BR', opcoesDecimal), classeSinal(r.varMensal)));
            tr.appendChild(celula(r.plShort === null ? '-' : r.plShort.toLocaleString('pt-BR', opcoesDecimal), classeSinal(r.plShort)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorShorts').textContent = filtrado.length + ' de ' + resumo.length + ' tickers com dado de short';
    }

    // ---------- Correlação Insiders × Shorts (Score/Convergência/Divergência/
    // Squeeze/Raio-X) ----------
    // Cruza os dois datasets já carregados (insiders.json + shorts.json)
    // inteiramente no cliente, sem nenhum dado novo do servidor. As duas cargas são
    // independentes uma da outra (arquivos diferentes, publicados em ciclos
    // diferentes) — por isso usa Promise.all pra esperar as duas em paralelo, em vez
    // de encadear uma depois da outra.
    var correlacaoIniciada = false;

    function carregarCorrelacaoSeAindaNao() {
        correlacaoIniciada = true;
        Promise.all([insidersPromise, garantirShortsCarregando()]).then(function () {
            popularTickersRaioX();
            selecionarTickerDoLink();
            renderizarScore();
            renderizarConvergencia();
            renderizarDivergencia();
            renderizarSqueeze();
            renderizarRaioX();
        });
    }

    // Rank "de competição" simplificado (empates não recebem o mesmo tratamento
    // rigoroso do RANK() do Excel/AssignRanks no backend — suficiente pra ordenar
    // estas views no cliente).
    function rankSimples(valores, descendente) {
        var indices = valores.map(function (_, i) { return i; });
        indices.sort(function (a, b) { return descendente ? valores[b] - valores[a] : valores[a] - valores[b]; });
        var ranks = new Array(valores.length);
        indices.forEach(function (idx, pos) { ranks[idx] = pos + 1; });
        return ranks;
    }

    // Combina o líquido de insider (R$, últimos 12 meses — reaproveita
    // agruparPorTicker, já usado em Ranking/Atividade) com a variação mensal do
    // saldo short invertida (short caindo = positivo/bullish — reaproveita
    // calcularResumoShorts, já usado na aba Shorts). Como as unidades são diferentes
    // (R$ vs %), a combinação usa RANKS, não os valores brutos — mesmo princípio do
    // ranking "5 em 1" de FIIs no backend: soma de ranks, menor = maior convicção.
    function calcularCorrelacaoInsiderShort() {
        var dozeMesesAtras = new Date();
        dozeMesesAtras.setMonth(dozeMesesAtras.getMonth() - 12);
        var dataMin = dozeMesesAtras.toISOString().slice(0, 10);

        var gruposInsider = agruparPorTicker(dadosGlobais, dataMin, null);
        var resumoShorts = calcularResumoShorts(dadosShorts);

        var porTickerShort = {};
        resumoShorts.forEach(function (r) { porTickerShort[r.ticker] = r; });

        var combinados = gruposInsider
            .filter(function (g) { return porTickerShort[g.ticker]; })
            .map(function (g) {
                var short = porTickerShort[g.ticker];
                var shortBullish = short.varMensal === null ? 0 : -short.varMensal;
                return {
                    ticker: g.ticker,
                    indices: short.indices,
                    insiderLiquido: g.valorLiquido,
                    shortVarMensal: short.varMensal,
                    shortBullish: shortBullish,
                    taxaTomadorMed: short.taxaTomadorMed,
                    saldoValor: short.saldoValor,
                };
            });

        var rankInsider = rankSimples(combinados.map(function (c) { return c.insiderLiquido; }), true);
        var rankShort = rankSimples(combinados.map(function (c) { return c.shortBullish; }), true);

        combinados.forEach(function (c, i) {
            c.rankInsider = rankInsider[i];
            c.rankShort = rankShort[i];
            c.scoreCombinado = rankInsider[i] + rankShort[i]; // menor = maior convicção de alta combinada
            c.direcaoInsider = c.insiderLiquido > 0 ? 'compra' : (c.insiderLiquido < 0 ? 'venda' : 'neutro');
            c.direcaoShort = c.shortBullish > 0 ? 'queda' : (c.shortBullish < 0 ? 'alta' : 'neutro'); // direção do saldo short
        });

        return combinados;
    }

    function filtrarPorIndiceCorrelacao(lista, idSelectIndice) {
        var el = document.getElementById(idSelectIndice);
        var indice = el ? el.value : '';
        if (!indice) return lista;
        return lista.filter(function (c) { return c.indices.indexOf(indice) !== -1; });
    }

    // ---------- Score de Convicção ----------
    function renderizarScore() {
        if (!correlacaoIniciada || !shortsCarregado) return;

        var direcao = document.getElementById('scoreDirecao').value;
        var topN = parseInt(document.getElementById('scoreTopN').value, 10) || 20;

        var lista = filtrarPorIndiceCorrelacao(calcularCorrelacaoInsiderShort(), 'scoreIndice');
        lista.sort(function (a, b) {
            return direcao === 'alta' ? a.scoreCombinado - b.scoreCombinado : b.scoreCombinado - a.scoreCombinado;
        });
        var top = lista.slice(0, topN);

        var corpo = document.getElementById('corpoScore');
        corpo.replaceChildren();
        top.forEach(function (c, i) {
            var tr = document.createElement('tr');
            tr.appendChild(celula(i + 1, 'ordem'));
            tr.appendChild(celulaTicker(c.ticker));
            tr.appendChild(celula(c.insiderLiquido.toLocaleString('pt-BR', opcoesInteiro), classeSinal(c.insiderLiquido)));
            tr.appendChild(celula(c.shortVarMensal === null ? '-' : c.shortVarMensal.toLocaleString('pt-BR', opcoesDecimal), classeSinal(c.shortBullish)));
            tr.appendChild(celula(c.scoreCombinado));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorScore').textContent = top.length + ' de ' + lista.length +
            ' tickers com dado de insider e de short nos últimos 12 meses';
    }

    // ---------- Convergência (sinais concordam) ----------
    function renderizarConvergencia() {
        if (!correlacaoIniciada || !shortsCarregado) return;

        var direcaoFiltro = document.getElementById('convergenciaDirecao').value;

        var convergentes = filtrarPorIndiceCorrelacao(calcularCorrelacaoInsiderShort(), 'convergenciaIndice')
            .filter(function (c) {
                return (c.direcaoInsider === 'compra' && c.direcaoShort === 'queda') ||
                       (c.direcaoInsider === 'venda' && c.direcaoShort === 'alta');
            })
            .map(function (c) {
                c.direcaoConvergencia = c.direcaoInsider === 'compra' ? 'alta' : 'baixa';
                return c;
            });

        if (direcaoFiltro) convergentes = convergentes.filter(function (c) { return c.direcaoConvergencia === direcaoFiltro; });
        convergentes.sort(function (a, b) { return a.scoreCombinado - b.scoreCombinado; });

        var corpo = document.getElementById('corpoConvergencia');
        corpo.replaceChildren();
        convergentes.forEach(function (c) {
            var tr = document.createElement('tr');
            var rotulo = c.direcaoConvergencia === 'alta' ? 'Alta' : 'Baixa';
            tr.appendChild(celulaTicker(c.ticker));
            tr.appendChild(celulaCarimbo(rotulo, c.direcaoConvergencia === 'alta' ? 'pos' : 'neg'));
            tr.appendChild(celula(c.insiderLiquido.toLocaleString('pt-BR', opcoesInteiro), classeSinal(c.insiderLiquido)));
            tr.appendChild(celula(c.shortVarMensal === null ? '-' : c.shortVarMensal.toLocaleString('pt-BR', opcoesDecimal), classeSinal(c.shortBullish)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorConvergencia').textContent = convergentes.length + ' tickers com insider e short apontando na mesma direção';
    }

    // ---------- Divergência (sinais discordam) ----------
    function renderizarDivergencia() {
        if (!correlacaoIniciada || !shortsCarregado) return;

        var divergentes = filtrarPorIndiceCorrelacao(calcularCorrelacaoInsiderShort(), 'divergenciaIndice')
            .filter(function (c) {
                return (c.direcaoInsider === 'compra' && c.direcaoShort === 'alta') ||
                       (c.direcaoInsider === 'venda' && c.direcaoShort === 'queda');
            })
            .map(function (c) {
                c.tipoDivergencia = c.direcaoInsider === 'compra' ? 'Insider compra, short sobe' : 'Insider vende, short cai';
                return c;
            });

        divergentes.sort(function (a, b) { return Math.abs(b.insiderLiquido) - Math.abs(a.insiderLiquido); });

        var corpo = document.getElementById('corpoDivergencia');
        corpo.replaceChildren();
        divergentes.forEach(function (c) {
            var tr = document.createElement('tr');
            tr.appendChild(celulaTicker(c.ticker));
            tr.appendChild(celulaCarimbo(c.tipoDivergencia, 'neutro'));
            tr.appendChild(celula(c.insiderLiquido.toLocaleString('pt-BR', opcoesInteiro), classeSinal(c.insiderLiquido)));
            tr.appendChild(celula(c.shortVarMensal === null ? '-' : c.shortVarMensal.toLocaleString('pt-BR', opcoesDecimal), classeSinal(c.shortBullish)));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorDivergencia').textContent = divergentes.length + ' tickers com insider e short discordando';
    }

    // ---------- Candidatos a Squeeze ----------
    // Sem % do free float nem Days to Cover (não vêm da série histórica coletada) —
    // usa como proxy de "crowding" a Taxa Tomador Média (custo de aluguel sobe
    // quando o papel fica escasso pra quem quer vender a descoberto), combinada com
    // compra recente de insider.
    function renderizarSqueeze() {
        if (!correlacaoIniciada || !shortsCarregado) return;

        var topN = parseInt(document.getElementById('squeezeTopN').value, 10) || 15;

        var lista = filtrarPorIndiceCorrelacao(calcularCorrelacaoInsiderShort(), 'squeezeIndice')
            .filter(function (c) { return c.direcaoInsider === 'compra'; });

        var rankTaxa = rankSimples(lista.map(function (c) { return c.taxaTomadorMed; }), true);
        lista.forEach(function (c, i) { c.scoreSqueeze = c.rankInsider + rankTaxa[i]; });
        lista.sort(function (a, b) { return a.scoreSqueeze - b.scoreSqueeze; });
        var top = lista.slice(0, topN);

        var corpo = document.getElementById('corpoSqueeze');
        corpo.replaceChildren();
        top.forEach(function (c, i) {
            var tr = document.createElement('tr');
            tr.appendChild(celula(i + 1, 'ordem'));
            tr.appendChild(celulaTicker(c.ticker));
            tr.appendChild(celula((c.taxaTomadorMed * 100).toLocaleString('pt-BR', opcoesDecimal)));
            tr.appendChild(celula(c.saldoValor.toLocaleString('pt-BR', opcoesInteiro)));
            tr.appendChild(celula(c.insiderLiquido.toLocaleString('pt-BR', opcoesInteiro), 'pos'));
            corpo.appendChild(tr);
        });

        document.getElementById('contadorSqueeze').textContent = top.length + ' de ' + lista.length +
            ' tickers com compra de insider nos últimos 12 meses, ordenados por taxa de aluguel + convicção de insider';
    }

    // ---------- Raio-X por Ticker ----------
    function popularTickersRaioX() {
        var select = document.getElementById('raioxTicker');
        if (!select || select.options.length > 1) return; // popula uma vez só
        var tickersInsider = dadosGlobaisCompletos.map(function (m) { return m.ticker; });
        var tickersShort = dadosShorts.map(function (p) { return p.ticker; });
        var todos = Array.from(new Set(tickersInsider.concat(tickersShort))).sort();
        todos.forEach(function (t) {
            var opt = document.createElement('option');
            opt.value = t;
            opt.textContent = t;
            select.appendChild(opt);
        });
    }

    function renderizarRaioX() {
        if (!correlacaoIniciada || !shortsCarregado) return;

        var ticker = document.getElementById('raioxTicker').value;

        var movimentos = dadosGlobaisCompletos.filter(function (m) { return m.ticker === ticker; })
            .slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; });
        var corpoInsider = document.getElementById('corpoRaioxInsider');
        corpoInsider.replaceChildren();
        movimentos.forEach(function (m) {
            var tipo = m.quantidade > 0 ? 'pos' : (m.quantidade < 0 ? 'neg' : 'neutro');
            var tr = document.createElement('tr');
            tr.appendChild(celula(formatarMes(m.data), 'data'));
            tr.appendChild(celula(m.quantidade.toLocaleString('pt-BR', opcoesInteiro), tipo));
            tr.appendChild(celula(m.valor.toLocaleString('pt-BR', opcoesInteiro), tipo));
            corpoInsider.appendChild(tr);
        });

        var pontos = dadosShorts.filter(function (p) { return p.ticker === ticker; })
            .slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; })
            .slice(0, 30);
        var corpoShort = document.getElementById('corpoRaioxShort');
        corpoShort.replaceChildren();
        pontos.forEach(function (p) {
            var tr = document.createElement('tr');
            tr.appendChild(celula(formatarData(p.data), 'data'));
            tr.appendChild(celula(p.saldoQtd.toLocaleString('pt-BR', opcoesInteiro)));
            tr.appendChild(celula(p.saldoValor.toLocaleString('pt-BR', opcoesInteiro)));
            tr.appendChild(celula(p.close.toLocaleString('pt-BR', opcoesDecimal)));
            corpoShort.appendChild(tr);
        });

        renderizarVisualRaioX(ticker, movimentos, pontos);
        document.getElementById('contadorRaiox').textContent = ticker
            ? (movimentos.length + ' movimentos de insider · ' + pontos.length + ' dias de short (mais recentes)')
            : 'Selecione um ticker.';
    }
    function itemVisual(tag, text, classe) {
        const el = document.createElement(tag);
        if (text != null) el.textContent = text;
        if (classe) el.className = classe;
        return el;
    }

    function selecionarTickerDoLink() {
        const ticker = location.hash.match(/^#raiox=([A-Z0-9]+)$/i)?.[1].toUpperCase();
        const select = document.getElementById('raioxTicker');
        if (ticker && [...select.options].some(option => option.value === ticker)) select.value = ticker;
    }

    function barras(alvo, linhas, vazio) {
        const max = Math.max(1, ...linhas.map(l => Math.abs(l.valor)));
        document.getElementById(alvo).replaceChildren(...(linhas.length ? linhas.map(({ ticker, valor, texto, classe }) => {
            const row = itemVisual('div', null, 'rank-row');
            const track = itemVisual('span', null, 'rank-track');
            const bar = itemVisual('span', null, 'rank-bar' + (classe ? ' ' + classe : ''));
            bar.style.width = 100 * Math.abs(valor) / max + '%';
            track.setAttribute('aria-hidden', 'true');
            track.append(bar);
            row.title = `${ticker} · ${texto}`;
            row.append(linkRaioX(ticker), track, itemVisual('span', texto, classe));
            return row;
        }) : [itemVisual('p', vazio, 'meta')]));
    }

    function renderizarBarrasRanking(top, campo, direcao) {
        const formato = campo === 'valorLiquido' ? reaisCompactos : compacto;
        document.getElementById('ranking-titulo').textContent = (direcao === 'compra' ? 'Maiores compras' : 'Maiores vendas') + ' no período';
        barras('ranking-grafico', top.map(g => ({ ticker: g.ticker, valor: g[campo], texto: formato.format(g[campo]),
            classe: direcao === 'compra' ? 'pos' : 'neg' })), 'Sem movimentos no período.');
    }

    function grupoResumo(titulo, linhas) {
        const grupo = itemVisual('div', null, 'grupo');
        const lista = itemVisual('ul', null, 'linhas');
        for (const [ticker, texto, classe] of linhas) {
            const item = itemVisual('li');
            item.append(linkRaioX(ticker), itemVisual('span', texto, 'valor ' + (classe || '')));
            lista.append(item);
        }
        grupo.append(itemVisual('h3', titulo), linhas.length ? lista : itemVisual('small', 'Sem dado no período'));
        return grupo;
    }

    function folhaResumo(titulo, ...itens) {
        const folha = itemVisual('section', null, 'sheet');
        folha.append(itemVisual('h2', titulo, 'eyebrow'), ...itens);
        return folha;
    }

    // o índice das outras visões, no desenho das regras do protótipo
    const VISOES = [
        ['Movimento', 'Tabela completa', 'tabela', 'cada mês de cada ativo'], ['Movimento', 'Atividade', 'atividade', 'quem se mexe mais'],
        ['Movimento', 'Sequências', 'sequencias', 'meses seguidos na mesma direção'], ['Movimento', 'Reversões', 'reversoes', 'quem mudou de lado'],
        ['Rankings', 'Compras', 'ranking=compra', 'maiores no período'], ['Rankings', 'Vendas', 'ranking=venda', 'maiores no período'],
        ['Rankings', 'Score', 'score', 'insiders e short em uma nota'], ['Sinais', 'Convergência', 'convergencia', 'os dois concordam'],
        ['Sinais', 'Divergência', 'divergencia', 'os dois discordam'], ['Sinais', 'Squeeze', 'squeeze', 'aluguel caro com compra'],
    ];
    function folhaVisoes() {
        return folhaResumo('Análises prontas', itemVisual('p', 'Escolha uma para abrir a tabela com os filtros dela.', 'meta'),
            ...VISOES.map(([grupo, nome, destino, texto]) => {
                const linha = itemVisual('a', null, 'regra');
                linha.href = '#' + destino;
                linha.append(itemVisual('span', grupo, 'eyebrow'), itemVisual('span', nome, 'chip'), itemVisual('span', '→'), itemVisual('span', texto));
                return linha;
            }));
    }

    const resumoAcoes = document.getElementById('acoes-resumo');
    resumoAcoes.textContent = 'Carregando destaques…';
    Promise.all([lerJson('../../resumo.json'), insidersPromise]).then(([{ insiders, shorts }]) => {
        const mes = insiders.mesMovimento ? formatarMes(insiders.mesMovimento + '-01') : 'sem movimento';
        const sequencias = [...calcularSequencias(dadosGlobais, 'compra'), ...calcularSequencias(dadosGlobais, 'venda')]
            .sort((a, b) => b.meses - a.meses).slice(0, 3);
        resumoAcoes.replaceChildren(
            folhaResumo('Insiders e shorts · ' + mes,
                grupoResumo('Compras', insiders.compras.map(r => [r.ticker, reaisCompactos.format(r.valor), 'pos'])),
                grupoResumo('Vendas', insiders.vendas.map(r => [r.ticker, reaisCompactos.format(r.valor), 'neg'])),
                grupoResumo('Sequências em andamento', sequencias.map(r => [r.ticker, `${r.meses} ${r.meses === 1 ? 'mês' : 'meses'}`])),
                grupoResumo('Mudanças no short', shorts.variacoes.map(r => [r.ticker, `${r.delta > 0 ? '▲' : r.delta < 0 ? '▼' : ''} ${compacto.format(Math.abs(r.delta))} ações`]))),
            folhaVisoes());
    }).catch(() => { resumoAcoes.replaceChildren(folhaResumo('Insiders e shorts', itemVisual('p', 'Destaques indisponíveis.', 'meta')), folhaVisoes()); });

    function eixoQuadrantes(valores, exibir) {
        const absolutos = valores.map(Math.abs).filter(v => v > 0).sort((a, b) => a - b);
        if (!absolutos.length) return { posicao: () => 50, marcas: [0], exibir };
        const max = absolutos.at(-1);
        const centro = absolutos[Math.floor(absolutos.length / 2)];
        const amplitude = Math.asinh(max / centro);
        const posicao = valor => 50 + 47 * Math.asinh(valor / centro) / amplitude;
        const potencia = 10 ** Math.floor(Math.log10(centro));
        const marcas = [potencia / 10, potencia, potencia * 10, potencia * 100, potencia * 1000];
        const visiveis = [];
        let anterior = 50;
        for (const marca of marcas) {
            const pos = posicao(marca);
            if (marca <= max && pos - anterior >= 12 && pos <= 97) {
                visiveis.push(marca);
                anterior = pos;
            }
        }
        if (!visiveis.length) visiveis.push(max);
        return { posicao, marcas: [...visiveis.map(v => -v).reverse(), 0, ...visiveis], exibir };
    }

    function renderizarQuadrantes() {
        const container = document.getElementById('quadrantes');
        const linhas = calcularCorrelacaoInsiderShort().filter(r => Number.isFinite(r.shortVarMensal));
        if (!linhas.length) {
            container.textContent = 'Sem dados combinados disponíveis.';
            return;
        }
        const x = eixoQuadrantes(linhas.map(r => r.insiderLiquido), v => compacto.format(v));
        const y = eixoQuadrantes(linhas.map(r => r.shortVarMensal), v => numero.format(v) + '%');
        const plot = itemVisual('div', null, 'scatter quadrantes-plot');
        const legenda = itemVisual('div', null, 'quadrantes-legenda');
        const detalhe = itemVisual('p', 'Passe o mouse ou use Tab para ver os valores de um ticker.', 'quadrantes-detalhe');
        const quadrantes = [
            ['Venda · short sobe', 'venda-sobe'], ['Compra · short sobe', 'compra-sobe'],
            ['Venda · short cai', 'venda-cai'], ['Compra · short cai', 'compra-cai'],
        ];
        const totais = new Map(quadrantes.map(([, chave]) => [chave, 0]));
        for (const [axis, escala] of [['x', x], ['y', y]]) {
            for (const marca of escala.marcas) {
                const guia = itemVisual('div', null, `scatter-grid-${axis}${marca === 0 ? ' guia-zero' : ''}`);
                guia.style[axis === 'x' ? 'left' : 'bottom'] = escala.posicao(marca) + '%';
                guia.append(itemVisual('span', escala.exibir(marca), 'scatter-axis-label'));
                plot.append(guia);
            }
        }
        for (const row of linhas) {
            const ponto = itemVisual('a', null, 'scatter-point');
            ponto.href = '#raiox=' + encodeURIComponent(row.ticker);
            ponto.title = `${row.ticker} · Insiders: ${reais.format(row.insiderLiquido)} · Short: ${numero.format(row.shortVarMensal)}%`;
            ponto.setAttribute('aria-label', ponto.title);
            ponto.style.left = x.posicao(row.insiderLiquido) + '%';
            ponto.style.bottom = y.posicao(row.shortVarMensal) + '%';
            const chave = row.insiderLiquido && row.shortVarMensal
                ? `${row.insiderLiquido > 0 ? 'compra' : 'venda'}-${row.shortVarMensal > 0 ? 'sobe' : 'cai'}`
                : 'neutro';
            if (totais.has(chave)) totais.set(chave, totais.get(chave) + 1);
            ponto.dataset.quadrante = chave;
            const mostrar = () => { detalhe.textContent = ponto.title; };
            ponto.addEventListener('pointerenter', mostrar);
            ponto.addEventListener('focus', mostrar);
            plot.append(ponto);
        }
        const neutros = linhas.length - [...totais.values()].reduce((a, b) => a + b, 0);
        for (const [nome, chave] of [...quadrantes, ['Sobre os eixos', 'neutro']]) {
            const item = itemVisual('span', `${nome} · ${totais.get(chave) ?? neutros}`);
            item.dataset.quadrante = chave;
            legenda.append(item);
        }
        container.replaceChildren(itemVisual('small', 'Variação mensal da posição vendida (%)'), plot,
            itemVisual('small', 'Saldo de insiders (R$)', 'scatter-unit scatter-unit-x'), legenda, detalhe,
            itemVisual('small', `${linhas.length} tickers · escala simétrica que amplia a região perto de zero. Os valores nas marcas são reais.`));
    }

    document.getElementById('carregar-quadrantes').addEventListener('click', async () => {
        const button = document.getElementById('carregar-quadrantes');
        button.disabled = true;
        await Promise.all([insidersPromise, garantirShortsCarregando()]);
        renderizarQuadrantes();
        if (shortsCarregado) button.hidden = true;
        else button.disabled = false;
    });

    function renderizarVisualRaioX(ticker, movimentos, pontos) {
        const target = document.getElementById('raiox-visual');
        target.hidden = !ticker;
        if (!ticker) {
            target.replaceChildren();
            return;
        }
        const ultimo = pontos[0];
        const fim = ultimo?.data || movimentos[0]?.data;
        target.replaceChildren(itemVisual('h2', ticker),
            itemVisual('p', ultimo ? `${reais.format(ultimo.close)} em ${formatarData(ultimo.data)} · ${(ultimo.indices || []).join(' / ')} · ${compacto.format(ultimo.saldoQtd)} ações vendidas a descoberto` : 'Sem posição vendida disponível.', 'meta'));
        if (!fim) return;
        const inicio = new Date(fim + 'T00:00:00Z');
        inicio.setUTCMonth(inicio.getUTCMonth() - 11, 1);
        const desde = inicio.toISOString().slice(0, 10);
        const mensais = movimentos.filter(m => m.data >= desde && m.data <= fim);
        target.append(graficoRaioX(mensais, [...pontos].reverse(), desde, fim),
            itemVisual('small', 'As duas faixas dividem a mesma linha do tempo, cada uma com a sua escala.'));
    }

    // duas faixas com o mesmo eixo de tempo: saldo mensal de insiders em cima, ações vendidas embaixo
    function graficoRaioX(movimentos, shorts, desde, fim) {
        const ns = 'http://www.w3.org/2000/svg';
        const cria = (tag, atributos, texto, dica) => {
            const el = document.createElementNS(ns, tag);
            for (const [nome, valor] of Object.entries(atributos)) el.setAttribute(nome, valor);
            if (texto != null) el.textContent = texto;
            if (dica) {
                const titulo = document.createElementNS(ns, 'title');
                titulo.textContent = dica;
                el.append(titulo);
            }
            return el;
        };
        const largura = Math.max(320, Math.min(1100, document.getElementById('raiox-visual').clientWidth));
        const svg = cria('svg', { viewBox: `0 0 ${largura} 300`, role: 'img',
            'aria-label': 'Saldo mensal de insiders e série recente de ações vendidas, na mesma linha do tempo', class: 'line-chart' });
        const esquerda = 8;
        const direita = largura - 14;
        const t0 = Date.parse(desde);
        const t1 = Math.max(t0 + 1, Date.parse(fim));
        const x = data => esquerda + (direita - esquerda) * (Date.parse(data) - t0) / (t1 - t0);
        const passo = largura < 520 ? 3 : 1;
        for (let i = 0; i < 12; i += passo) {
            const data = new Date(t0);
            data.setUTCMonth(data.getUTCMonth() + i);
            const iso = data.toISOString().slice(0, 10);
            svg.append(cria('path', { d: `M${x(iso)} 22V142M${x(iso)} 186V276`, stroke: 'var(--line)', 'stroke-width': 1 }),
                cria('text', { x: x(iso) + 3, y: 292 }, formatarMes(iso)));
        }
        const zero = 82;
        const maxValor = Math.max(1, ...movimentos.map(m => Math.abs(m.valor)));
        svg.append(cria('text', { x: esquerda, y: 14 }, `Insiders por mês (máx. ${reaisCompactos.format(maxValor === 1 ? 0 : maxValor)})`),
            cria('line', { x1: esquerda, x2: direita, y1: zero, y2: zero, stroke: 'var(--muted)', 'stroke-width': 1 }));
        const espessura = Math.min(22, (direita - esquerda) / 12 * .5);
        for (const m of movimentos) {
            const altura = m.valor ? Math.max(1.5, 54 * Math.abs(m.valor) / maxValor) : 0;
            svg.append(cria('rect', { x: Math.min(x(m.data) + 3, direita - espessura), y: m.valor >= 0 ? zero - altura : zero, width: espessura, height: altura, rx: 2,
                fill: m.valor >= 0 ? 'var(--green)' : 'var(--red)' }, null, `${formatarMes(m.data)} · ${reaisCompactos.format(m.valor)}`));
        }
        if (!shorts.length) {
            svg.append(cria('text', { x: esquerda, y: 176 }, 'Sem série de posição vendida'));
            return svg;
        }
        const valores = shorts.map(p => p.saldoQtd);
        const min = Math.min(...valores);
        const max = Math.max(...valores);
        const y = v => 268 - 72 * (v - min) / (max - min || 1);
        svg.append(cria('text', { x: esquerda, y: 176 }, `Ações vendidas (de ${compacto.format(min)} a ${compacto.format(max)})`),
            cria('polyline', { points: shorts.map(p => `${x(p.data)},${y(p.saldoQtd)}`).join(' '), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
        for (const p of shorts) {
            svg.append(cria('circle', { cx: x(p.data), cy: y(p.saldoQtd), r: 7, fill: 'transparent' }, null, `${formatarData(p.data)} · ${compacto.format(p.saldoQtd)} ações · ${reais.format(p.close)}`));
        }
        return svg;
    }

    function graficoSeries(pontos, titulo, series) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 300 58');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', titulo);
        svg.classList.add('line-chart');
        for (const [campo, cor] of series) {
            const valores = pontos.map(p => p[campo]);
            const min = Math.min(...valores);
            const amplitude = Math.max(...valores) - min || 1;
            const linha = document.createElementNS(ns, 'polyline');
            linha.setAttribute('points', valores.map((v, i) =>
                `${3 + 294 * i / Math.max(1, valores.length - 1)},${54 - (v - min) * 50 / amplitude}`).join(' '));
            linha.setAttribute('fill', 'none');
            linha.setAttribute('stroke', cor);
            linha.setAttribute('stroke-width', '2');
            linha.setAttribute('vector-effect', 'non-scaling-stroke');
            svg.append(linha);
        }
        return svg;
    }

    function renderizarGraficosShorts(resumo) {
        const destaques = resumo.filter(r => Number.isFinite(r.varSemanal))
            .sort((a, b) => Math.abs(b.varSemanal) - Math.abs(a.varSemanal)).slice(0, 3);
        document.getElementById('shorts-graficos').replaceChildren(...destaques.flatMap(r => {
            const recentes = dadosShorts.filter(p => p.ticker === r.ticker)
                .sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30).reverse();
            const pontos = [...new Map(recentes.map(p => [p.data, p])).values()]; // a fonte repete alguns dias
            return [linkRaioX(r.ticker), graficoSeries(pontos, 'Ações vendidas de ' + r.ticker, [['saldoQtd', 'var(--accent)']]),
                graficoSeries(pontos, 'Cotação de ' + r.ticker, [['close', 'var(--muted)']])];
        }));
        document.getElementById('shorts-variacoes').replaceChildren(...destaques.map(r => {
            const item = itemVisual('li');
            const nome = itemVisual('span');
            nome.append(linkRaioX(r.ticker), ' ', itemVisual('span', 'valor vendido', 'chip'));
            item.append(nome, itemVisual('span', `${r.varSemanal > 0 ? '▲ +' : '▼ '}${numero.format(r.varSemanal)}%`, 'valor ' + classeSinal(r.varSemanal)));
            return item;
        }));
        const raiox = document.getElementById('shorts-raiox');
        raiox.href = '#raiox' + (destaques[0] ? '=' + encodeURIComponent(destaques[0].ticker) : '');
    }

    function renderizarResumoShorts(resumo) {
        const maiores = [...resumo].sort((a, b) => b.saldoValor - a.saldoValor);
        const pico = campo => resumo.filter(r => Number.isFinite(r[campo])).sort((a, b) => b[campo] - a[campo])[0];
        const alta = pico('varSemanal');
        const taxa = pico('taxaTomadorMed');
        const total = resumo.reduce((soma, r) => soma + (r.saldoValor || 0), 0);
        document.getElementById('shorts-kpis').replaceChildren(...[
            ['Total vendido', reaisCompactos.format(total), `${resumo.length} tickers`],
            ['Maior posição', maiores[0]?.ticker, maiores[0] && reaisCompactos.format(maiores[0].saldoValor)],
            ['Maior alta em 5 pregões', alta?.ticker, alta && `${alta.varSemanal > 0 ? '+' : ''}${numero.format(alta.varSemanal)}% no valor vendido`],
            ['Aluguel mais caro', taxa?.ticker, taxa && `${numero.format(taxa.taxaTomadorMed * 100)}% de taxa média`],
        ].map(([rotulo, valor, detalhe]) => {
            const folha = itemVisual('div', null, 'sheet');
            folha.append(itemVisual('span', rotulo, 'eyebrow'), itemVisual('span', valor || '-', 'big'), itemVisual('small', detalhe || 'Sem dado'));
            return folha;
        }));
        barras('shorts-maiores', maiores.slice(0, 10).map(r => ({ ticker: r.ticker, valor: r.saldoValor,
            texto: reaisCompactos.format(r.saldoValor) })), 'Sem posição vendida para estes filtros.');
    }

    // escolher no seletor muda o endereço, para dar para compartilhar e voltar
    document.getElementById('raioxTicker').addEventListener('change', evento => {
        history.replaceState(null, '', '#raiox' + (evento.target.value ? '=' + encodeURIComponent(evento.target.value) : ''));
    });

    function abrirViewDaUrl() {
        var view = location.hash.slice(1).split('=')[0];
        var exists = /^[a-z]+$/.test(view) && document.getElementById('secao-' + view);
        trocarView(exists ? view : 'painel');
    }
    window.addEventListener('hashchange', abrirViewDaUrl);
    abrirViewDaUrl();
