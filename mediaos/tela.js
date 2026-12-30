// Desenha o contrato medi-painel/v1. Não busca nada e não conhece endereços.
const ABAS = [["esteira", "Esteira"], ["calendario", "Calendário"], ["biblioteca", "Biblioteca"]];
const ICONES = {
  claquete: ["M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z", "m6.2 5.3 3.1 3.9", "m12.4 3.4 3.1 4", "M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"],
  certo: ["M20 6 9 17l-5-5"],
  fechar: ["M18 6 6 18", "m6 6 12 12"],
  voltar: ["m12 19-7-7 7-7", "M19 12H5"],
};
const CORES = { Tecnologia: "rosa", Games: "roxo", Debates: "azul" };
const numero = new Intl.NumberFormat("pt-BR");

function el(nome, props = {}, ...filhos) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "onclick") e.addEventListener("click", v);
    else if (k === "style") e.style.cssText = v; // pelo objeto: a política da página recusa estilo no HTML
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}

function icone(nome, lado) {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ width: lado, height: lado, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v);
  for (const d of ICONES[nome]) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}

// As datas chegam no horário de Brasília e são mostradas como vieram, sem passar pelo fuso do aparelho.
const dia = (q) => (q ? q.slice(8, 10) + "/" + q.slice(5, 7) : "sem data");
const hora = (q) => (q ? q.slice(11, 13) + "h" + (q.slice(14, 16) === "00" ? "" : q.slice(14, 16)) : "");
const junto = (...partes) => partes.filter(Boolean).join(" · ");
const minutos = (s) => (s >= 60 ? Math.round(s / 60) + " min" : s ? s + " s" : null);
const fora = (link, texto) => el("a", { href: link, target: "_blank", rel: "noreferrer" }, texto);
const etiqueta = (nicho) => el("span", { class: "ch ch-" + (CORES[nicho] || "outra") }, nicho);
const vazio = (texto) => el("p", { class: "muted small vazio" }, texto);

export function criarTela(raiz, tentarDeNovo) {
  let dados = null, erro = null, aba = "esteira", abrirDepois = null;

  function lerEndereco() {
    const alvo = decodeURIComponent(location.hash.slice(1));
    if (alvo.startsWith("peca=")) abrirDepois = alvo.slice(5);
    else if (ABAS.some(([id]) => id === alvo)) aba = alvo;
  }

  function cabecalho(p) {
    const selo = !p ? (erro ? "Sem leitura" : "Lendo a plataforma") : p.exemplo ? "Dados de exemplo · nada aqui é real"
      : (p.publico ? "Atualizado em " : "Só leitura · lido em ") + dia(p.lido_em) + ", " + hora(p.lido_em);
    return el("header", { class: "top" },
      el("div", {}, el("div", { class: "eyebrow" }, icone("claquete", 12), " Techcode · Mídia e conteúdo"),
        el("h1", {}, "Media", el("em", {}, "OS"))),
      el("span", { class: "demo" }, selo));
  }

  function avisoDeErro() {
    const falhas = dados?.painel.falhas || [];
    if (!erro && !falhas.length) return null;
    return el("div", { class: "erro", role: "alert" },
      erro && el("p", {}, el("b", {}, "Não consegui ler a plataforma: "), erro, ".", dados && " Os números abaixo são da última leitura."),
      falhas.length > 0 && el("p", {}, el("b", {}, "Nem tudo foi lido. "), falhas.map((f) => f.fonte + ": " + f.motivo).join("; "), "."),
      el("button", { onclick: tentarDeNovo }, "Tentar de novo"));
  }

  const total = (e) => (e.total === null ? "–" : numero.format(e.total) + (e.ou_mais ? "+" : ""));

  function cartao(p, etapas) {
    const passo = etapas.findIndex((e) => e.id === p.etapa);
    return el("button", { class: "card", onclick: () => abrir(p) },
      etiqueta(p.nicho), el("b", { class: "cortado" }, p.titulo),
      el("span", { class: "muted small" }, junto(p.tema, p.origem?.canal, dia(p.quando))),
      el("span", { class: "prog", role: "img", "aria-label": `Etapa ${passo + 1} de ${etapas.length}` },
        el("i", { style: `width:${(passo / (etapas.length - 1)) * 100}%` })));
  }

  function esteira(p) {
    return el("div", { class: "board", tabindex: "0", role: "region", "aria-label": "Esteira, role para o lado" },
      p.etapas.map((e) => {
        const resto = e.total === null || e.ou_mais ? 0 : e.total - e.pecas.length;
        return el("section", { class: "col" }, el("h2", { class: "colhead" }, e.nome),
          e.pecas.map((x) => cartao(x, p.etapas)),
          !e.pecas.length && vazio(e.total === null ? "Não foi possível ler." : "Nada nesta etapa agora."),
          resto > 0 && e.pecas.length > 0 && vazio("mais " + numero.format(resto)),
          e.avisos.map(vazio));
      }));
  }

  function linha(quando, titulo, detalhe, marca, extra) {
    const partes = [el("span", { class: "date" }, dia(quando)),
      el("span", { class: "grow" }, el("b", {}, titulo), el("span", { class: "muted small" }, " · " + detalhe)),
      el("span", { class: "tag" + (extra.alerta ? " alerta" : "") }, marca)];
    return extra.abrir ? el("button", { class: "row", onclick: extra.abrir }, partes)
      : extra.link ? el("a", { class: "row", href: extra.link, target: "_blank", rel: "noreferrer" }, partes)
        : el("div", { class: "row" }, partes);
  }

  function calendario(p) {
    const nome = (id) => p.etapas.find((e) => e.id === id).nome;
    return el("div", {},
      el("section", { class: "panel" }, el("h2", { class: "eyebrow" }, "Próximas publicações"),
        p.proximas.itens.map((x) => linha(x.quando, x.peca.titulo, junto(hora(x.quando), x.peca.nicho), nome(x.peca.etapa), { abrir: () => abrir(x.peca) })),
        !p.proximas.itens.length && vazio(p.proximas.lido ? "Nenhum vídeo pronto para os próximos horários." : "Não foi possível ler a agenda."),
        p.proximas.avisos.map(vazio)),
      el("section", { class: "panel" }, el("h2", { class: "eyebrow" }, p.publico ? "Últimas publicações" : "Últimas tentativas"),
        p.ultimas.itens.map((x) => linha(x.quando, x.titulo || "Nenhum vídeo escolhido", junto(hora(x.quando), x.nicho, x.motivo), x.situacao, { link: x.link, alerta: x.situacao === "Não saiu" })),
        !p.ultimas.itens.length && vazio(p.ultimas.lido ? "Nenhuma publicação registrada." : "Não foi possível ler as publicações.")));
  }

  function biblioteca(p) {
    if (!p.modelos.itens.length) return vazio(p.modelos.lido ? "Nenhum modelo de edição cadastrado." : "Não foi possível ler os modelos.");
    return el("div", { class: "assets" }, p.modelos.itens.map((m) => {
      const nome = m.nome.replaceAll("-", " ");
      return el("div", { class: "asset" }, el("div", { class: "thumb", "aria-hidden": "true" }, nome[0].toUpperCase() + nome.slice(1, 2)),
        el("b", {}, nome[0].toUpperCase() + nome.slice(1)),
        el("span", { class: "muted small" }, m.cortes === null ? "Uso não lido" : m.cortes ? `${numero.format(m.cortes)} ${m.cortes > 1 ? "cortes" : "corte"}` : "Ainda sem corte"));
    }));
  }

  function abrir(p) {
    const etapas = dados.painel.etapas, passo = etapas.findIndex((e) => e.id === p.etapa), o = p.origem;
    const feito = (sim, texto) => el("li", { class: "check" }, el("span", { class: "caixinha" + (sim ? " sim" : "") }, sim && icone("certo", 11)),
      texto, el("span", { class: "so-leitor" }, sim ? " (feito)" : " (falta)"));
    const gaveta = el("dialog", { class: "drawer", "aria-label": p.titulo },
      el("div", {},
        el("button", { class: "close", "aria-label": "Fechar", onclick: () => gaveta.close() }, icone("fechar", 16)),
        etiqueta(p.nicho), el("h2", {}, p.titulo),
        el("p", { class: "muted small" }, junto(p.tema, p.modelo && "modelo " + p.modelo.replaceAll("-", " "), p.duracao_s && "corte de " + minutos(p.duracao_s)) || "Sem mais detalhes"),
        !dados.painel.publico && el("h3", { class: "eyebrow" }, "Vídeo de origem"),
        !dados.painel.publico && el("div", { class: "campo" }, o ? [o.link ? fora(o.link, o.titulo) : o.titulo, el("span", { class: "muted small" }, junto(o.canal, minutos(o.duracao_s)))]
          : el("span", { class: "muted" }, "Origem não encontrada na fila.")),
        el("h3", { class: "eyebrow" }, "Caminho até o YouTube"),
        el("ul", {}, feito(passo > 1, "Corte editado"), feito(passo > 2, "Aprovação"), feito(passo > 3, "Título e descrição"), feito(passo > 4, "Publicação")),
        el("h3", { class: "eyebrow" }, "Etapa atual"),
        el("div", { class: "moves" }, etapas.map((e, i) => el("span", i === passo ? { class: "on", "aria-current": "step" } : {}, i === passo && icone("certo", 12), e.nome))),
        p.link && el("p", { class: "assistir" }, fora(p.link, "Assistir no YouTube"))));
    gaveta.addEventListener("click", (ev) => ev.target === gaveta && gaveta.close());
    gaveta.addEventListener("close", () => gaveta.remove());
    raiz.append(gaveta);
    gaveta.showModal();
  }

  function desenhar() {
    if (raiz.querySelector("dialog[open]")) return; // não troca a tela debaixo de quem está lendo
    const p = dados?.painel, foco = document.activeElement?.dataset?.aba;
    const rolado = raiz.querySelector(".board")?.scrollLeft || 0;
    raiz.replaceChildren(el("main", { class: "wrap" }, cabecalho(p), avisoDeErro(),
      p && el("div", { class: "strip" }, p.etapas.map((e) => el("div", {}, el("b", {}, total(e)), el("span", {}, e.nome)))),
      p && el("nav", { class: "tabs", "aria-label": "Partes do painel" }, ABAS.map(([id, nome]) => el("button", {
        "data-aba": id, "aria-current": aba === id && "page",
        onclick: () => { aba = id; history.replaceState(null, "", "#" + id); desenhar(); },
      }, nome))),
      p && { esteira, calendario, biblioteca }[aba](p)),
    ...(dados?.atalho ? [el("a", { class: "atalho", href: dados.atalho.link }, icone("voltar", 14), dados.atalho.nome)] : []));
    if (rolado && aba === "esteira") raiz.querySelector(".board").scrollLeft = rolado;
    if (foco) raiz.querySelector(`[data-aba="${foco}"]`)?.focus();
    if (p && abrirDepois) {
      const x = p.etapas.flatMap((e) => e.pecas).find((y) => y.id === abrirDepois);
      abrirDepois = null;
      if (x) abrir(x);
    }
  }

  addEventListener("hashchange", () => { lerEndereco(); desenhar(); });
  lerEndereco();
  desenhar();
  return {
    mostrar(novo) { dados = novo; erro = null; desenhar(); },
    falhar(motivo) { erro = motivo; desenhar(); },
  };
}
