// Camada de tela: recebe o painel (contrato painel-afiliados/v1) e desenha. Não conhece servidor, rota nem endereço;
// sem `atalhos` (versão pública), os botões que levam à plataforma simplesmente não aparecem.
const ICONES = { // Lucide (licença ISC)
  sacola: ["M16 10a4 4 0 0 1-8 0", "M3.103 6.034h17.794", "M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"],
  agenda: ["M16 14v2.2l1.6 1", "M16 2v4", "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5", "M3 10h5", "M8 2v4", "M22 16a6 6 0 1 1-12 0a6 6 0 1 1 12 0"],
  abrir: ["M7 7h10v10", "M7 17 17 7"],
  lista: ["M3 5h.01", "M3 12h.01", "M3 19h.01", "M8 5h13", "M8 12h13", "M8 19h13"],
  voltar: ["m12 19-7-7 7-7", "M19 12H5"],
  alerta: ["m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", "M12 9v4", "M12 17h.01"],
};
const ESTADOS = {
  "na-fila": "na fila", "em-andamento": "em curso", concluida: "concluída", falhou: "falhou", cancelada: "cancelada",
  desconhecido: "não sei", "em-dia": "em dia", atrasado: "atrasado", "sem-execucao": "sem execução",
};
export const ABAS = [["movimento", "Rodadas & pedidos"], ["nichos", "Nichos"], ["ofertas", "Ofertas"], ["fluxos", "Fluxos"]];

function el(nome, props = {}, ...filhos) {
  const no = document.createElement(nome);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined && v !== false) no.setAttribute(k, v === true ? "" : v);
  no.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}
function icone(nome, tamanho = 14) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ width: tamanho, height: tamanho, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const d of ICONES[nome]) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.append(p); }
  return svg;
}

const FUSO = { timeZone: "America/Sao_Paulo" };
const inteiro = (n) => (n === null || n === undefined ? "sem dado" : n.toLocaleString("pt-BR"));
const reais = (n) => (n === null || n === undefined ? "sem preço" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dia = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { ...FUSO, day: "2-digit", month: "2-digit" }) : "sem data");
const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" }) : "");
const plural = (n, um, varios) => `${inteiro(n)} ${n === 1 ? um : varios}`;
const duracao = (m) => (m === null || m === undefined ? "" : m < 1 ? "< 1 min" : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : plural(Math.floor(m / 1440), "dia", "dias"));
const sair = { target: "_blank", rel: "noopener noreferrer" };

const etiqueta = (estado) => el("span", { class: `pill e-${estado}` }, ESTADOS[estado] ?? "não sei");
const selo = (estado) => el("span", { class: `tier e-${estado}` }, ESTADOS[estado] ?? "não sei");
const vazio = (texto) => el("p", { class: "vazio" }, texto);
const semLeitura = (oque) => el("div", { class: "aviso" }, icone("alerta", 16), el("span", {}, `Não foi possível ler ${oque} agora. Isto não quer dizer que não exista nada.`));

function movimento(p, atalhos) {
  const linhas = p.movimento;
  const barra = el("div", { class: "bar" },
    el("p", { class: "muted" }, p.publico ? "Rodadas de curadoria: tempo até ficar pronto e ofertas novas." : "Rodadas de curadoria e pedidos do grupo: tempo até ficar pronto e resultado."),
    atalhos && el("a", { class: "btn", href: atalhos.filas, ...sair }, icone("agenda"), "Abrir as filas"));
  if (linhas === null) return [barra, semLeitura("as rodadas e os pedidos")];
  if (!linhas.length) return [barra, vazio("Nenhuma rodada ou pedido registrado ainda.")];
  return [barra, el("div", { class: "table", role: "list" }, linhas.map((l) => el("div", { class: "tr", role: "listitem" },
    el("span", { class: "mono" }, l.id),
    el("span", { class: "grow" }, el("b", {}, l.titulo),
      el("small", {}, [l.tipo === "rodada" ? `Rodada das ${hora(l.quando)}` : `Links pedidos às ${hora(l.quando)}`, dia(l.quando), l.tentativas > 1 && `${l.tentativas} tentativas`].filter(Boolean).join(" · "))),
    el("span", { class: "fim" },
      l.minutos !== null && el("span", { class: "mono" }, duracao(l.minutos)),
      l.novas !== null && el("span", { class: "mono strong" }, `+${plural(l.novas, "oferta", "ofertas")}`),
      etiqueta(l.estado),
      atalhos && el("a", { class: "ghost", href: l.tipo === "rodada" ? atalhos.filas : atalhos.execucoes, ...sair, "aria-label": `Ver ${l.id} na plataforma`, title: "Ver na plataforma" }, icone("abrir"))),
  )))];
}

function nichos(p, atalhos) {
  if (p.nichos === null) return semLeitura("os nichos");
  if (!p.nichos.length) return vazio("Nenhum nicho passou pela curadoria ainda.");
  return el("div", { class: "grid" }, p.nichos.map((n) => el("article", { class: "card" },
    el("div", { class: "row" }, el("b", {}, n.nome), selo(n.estado)),
    el("small", { class: "muted" }, [plural(n.rodadas, "rodada", "rodadas"), n.termos !== null && plural(n.termos, "termo de busca", "termos de busca")].filter(Boolean).join(" · ")),
    el("div", { class: "big" }, inteiro(n.aprovadas), n.aprovadas !== null && el("small", {}, n.aprovadas === 1 ? " aprovada" : " aprovadas")),
    atalhos && el("a", { class: "btn", href: atalhos.filas, ...sair, "aria-label": `Ver a fila do nicho ${n.nome}` }, icone("lista"), "Ver a fila"))));
}

function ofertas(p) {
  if (p.ofertas === null) return semLeitura("as ofertas aprovadas");
  if (!p.ofertas.length) return vazio("Nenhuma oferta aprovada nas últimas rodadas.");
  const grade = el("div", { class: "grid" }, p.ofertas.map((o) => el("article", { class: "card" },
    el("small", { class: "muted" }, o.nicho), el("b", {}, o.titulo),
    el("div", { class: "big" }, reais(o.preco)),
    el("span", { class: "muted" }, [
      o.desconto_pct !== null && `Desconto de ${o.desconto_pct.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`,
      o.nota !== null && `nota ${o.nota.toLocaleString("pt-BR")}`, !o.com_link && "sem link",
      p.publico && `preço em ${dia(o.quando)}`,
    ].filter(Boolean).join(" · ")))));
  return p.publico ? [el("p", { class: "muted nota" }, "Preços do dia da curadoria. Podem ter mudado: confira na loja."), grade] : grade;
}

function fluxos(p, atalhos) {
  if (p.fluxos === null) return semLeitura("a situação dos fluxos");
  if (!p.fluxos.length) return vazio("Nenhum fluxo de afiliados encontrado.");
  const agora = Date.parse(p.atualizado_em);
  return el("div", { class: "grid" }, p.fluxos.map((f) => el("article", { class: "card" },
    el("div", { class: "row" }, el("b", {}, f.titulo), selo(f.estado)),
    el("small", { class: "muted" }, [f.agenda ?? "Sem agenda ligada", f.conferidas && `${f.falhas ? plural(f.falhas, "falha", "falhas") : "sem falhas"} em ${f.conferidas}`].filter(Boolean).join(" · ")),
    el("div", { class: "big" }, f.ultima ? duracao(Math.max(0, Math.round((agora - Date.parse(f.ultima)) / 60000))) : "nunca", f.ultima && el("small", {}, " desde a última")),
    atalhos && el("a", { class: "btn", href: atalhos.fluxos[f.id], ...sair, "aria-label": `Abrir o fluxo ${f.titulo}` }, icone("abrir"), "Abrir o fluxo"))));
}

const DESENHOS = { movimento, nichos, ofertas, fluxos };

export function erroTotal(mensagem, tentar) {
  const botao = el("button", { class: "btn", type: "button" }, "Tentar de novo");
  botao.addEventListener("click", tentar);
  return el("div", { class: "aviso grande", role: "alert" }, icone("alerta", 20),
    el("div", {}, el("b", {}, "O painel está sem dados"), el("p", {}, `${mensagem} Nenhum número foi mostrado para não confundir.`), botao));
}

/** No celular as abas não cabem todas: rola só a fileira até a ativa aparecer inteira. */
function mostrarAbaAtiva(nav) {
  const a = nav.querySelector("[aria-current]").getBoundingClientRect(), n = nav.getBoundingClientRect();
  if (a.right > n.right) nav.scrollLeft += a.right - n.right;
  else if (a.left < n.left) nav.scrollLeft -= n.left - a.left;
}

/** Desenha o painel inteiro dentro de `raiz`. `falha` é o texto da última atualização que não deu certo, se houver. */
export function desenhar(raiz, { painel: p, atalhos, aba, falha, trocar }) {
  const abas = p.publico ? ABAS.filter(([k]) => k !== "fluxos").map(([k, r]) => [k, k === "movimento" ? "Rodadas" : r]) : ABAS;
  if (!abas.some(([k]) => k === aba)) aba = abas[0][0];
  const n = p.numeros, quando = `${dia(p.atualizado_em)}, ${hora(p.atualizado_em)}`;
  const numero = (rotulo, valor, classe) => el("div", {}, el("span", {}, rotulo), el("b", { class: valor === null ? "sem" : classe }, inteiro(valor)));
  const nav = el("nav", { class: "tabs", "aria-label": "Partes do painel" }, abas.map(([k, rotulo]) => {
    const b = el("button", { type: "button", "aria-current": aba === k ? "page" : null, "data-aba": k }, rotulo);
    b.addEventListener("click", () => trocar(k));
    return b;
  }));
  const nome = abas.find(([k]) => k === aba)[1];
  raiz.replaceChildren(...[
    el("header", { class: "top" },
      el("div", {}, el("div", { class: "eyebrow" }, icone("sacola", 12), " Techcode · AfiliadosOS"), el("h1", {}, "Afiliados ", el("span", {}, "&"), " Ofertas")),
      el("span", { class: "demo" }, p.exemplo ? `Dados de exemplo · só leitura · ${quando}` : `${p.publico ? "Atualizado" : "Só leitura · atualizado"} em ${quando}`)),
    falha && el("div", { class: "aviso", role: "alert" }, icone("alerta", 16), el("span", {}, `${falha} Os números abaixo são de ${quando}.`)),
    p.sem_leitura.length > 0 && el("div", { class: "aviso", role: "status" }, icone("alerta", 16), el("span", {}, `Sem leitura agora: ${p.sem_leitura.join(", ")}.`)),
    el("div", { class: "kpis" }, numero("Ofertas aprovadas", n.aprovadas), numero("Na fila agora", n.na_fila),
      numero("Novas em 7 dias", n.novas_7d, "hi"), numero("Pedidos atendidos", n.pedidos_atendidos)),
    nav,
    el("section", { "aria-label": nome }, DESENHOS[aba](p, atalhos)),
    atalhos && el("a", { class: "volta", href: atalhos.inicio, ...sair }, icone("voltar"), "Plataforma"),
    p.publico && el("a", { class: "volta", href: "../index.html" }, icone("voltar"), "TechEcode"),
  ].filter(Boolean));
  mostrarAbaAtiva(nav);
  document.fonts?.ready.then(() => mostrarAbaAtiva(nav)); // a letra muda a largura das abas
}
