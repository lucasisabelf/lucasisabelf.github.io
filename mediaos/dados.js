// Dados da versão pública: um arquivo pronto ao lado da página. Não há servidor nem endereço da plataforma.
export async function ler() {
  const r = await fetch("painel.json", { cache: "no-cache" }).catch(() => null);
  const painel = r?.ok ? await r.json().catch(() => null) : null;
  if (painel?.contrato !== "medi-painel/v1") throw new Error("os números não carregaram");
  return { painel, atalho: { link: "../index.html", nome: "TechEcode" } };
}
