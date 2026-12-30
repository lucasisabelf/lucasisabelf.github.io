import { lerPainel } from "./dados.js";
import { ABAS, desenhar, erroTotal } from "./tela.js";

const raiz = document.getElementById("painel");
const abaDoEndereco = () => { const a = location.hash.slice(1); return ABAS.some(([k]) => k === a) ? a : ABAS[0][0]; };
let ultimo = null, falha = "", lendo = false;

function mostrar(focar = false) {
  if (!ultimo) return;
  desenhar(raiz, { ...ultimo, aba: abaDoEndereco(), falha, trocar: (k) => { history.replaceState(null, "", location.pathname + location.search + "#" + k); mostrar(true); } });
  if (focar) raiz.querySelector('[aria-current="page"]')?.focus();
}
async function atualizar() {
  if (lendo) return;
  lendo = true;
  raiz.setAttribute("aria-busy", "true");
  const foco = raiz.contains(document.activeElement) ? document.activeElement.dataset.aba : null;
  try {
    ultimo = await lerPainel();
    falha = "";
  } catch (e) {
    falha = e.message;
  }
  lendo = false;
  raiz.setAttribute("aria-busy", "false");
  if (ultimo) mostrar(!!foco);
  else raiz.replaceChildren(erroTotal(falha, atualizar));
}
addEventListener("hashchange", () => mostrar());
atualizar();
setInterval(() => { if (!document.hidden) atualizar(); }, 120000);
