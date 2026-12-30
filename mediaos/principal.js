import { ler } from "./dados.js";
import { criarTela } from "./tela.js";

const tela = criarTela(document.getElementById("painel"), atualizar);

async function atualizar() {
  try {
    tela.mostrar(await ler());
  } catch (e) {
    tela.falhar(e.message);
  }
}

atualizar();
setInterval(() => document.hidden || atualizar(), 120_000);
