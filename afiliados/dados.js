// Dados da versão pública: um arquivo pronto ao lado da página. Não há servidor nem endereço da plataforma.
export async function lerPainel() {
  const r = await fetch("painel.json", { cache: "no-cache" }).catch(() => null);
  const painel = r?.ok ? await r.json().catch(() => null) : null;
  if (painel?.contrato !== "painel-afiliados/v1") throw new Error("Os números não carregaram.");
  return { painel, atalhos: null };
}
