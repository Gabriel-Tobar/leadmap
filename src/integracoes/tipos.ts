/** Um negócio encontrado em qualquer fonte, antes de virar lead. */
export interface Achado {
  origem: string; origem_id: string; nome: string; categoria: string | null; telefone: string | null; telefone2?: string | null; contato?: string | null; cargo?: string | null; cnpj?: string | null; razao_social?: string | null; linkedin?: string | null; whatsapp?: string | null;
  email: string | null; site: string | null; instagram: string | null; facebook?: string | null;
  endereco: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null;
  lat: number | null; lng: number | null; nota: number | null; avaliacoes: number | null; link_mapa: string | null;
}
export interface Ponto { lat: number; lng: number; nome: string; cidade?: string | null; bairro?: string | null; uf?: string | null }
/** Erro com texto pronto para ser lido por quem usa o sistema. */
export class ErroUsuario extends Error {}

export async function pedirJson<T>(url: string, opcoes: RequestInit, servico: string, tempo = 20000): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(tempo) });
  } catch (e) {
    throw new ErroUsuario((e as Error).name === 'TimeoutError'
      ? `${servico} demorou demais para responder. Tente de novo em instantes.`
      : `Não consegui falar com ${servico}. Confira sua internet.`);
  }
  const corpo = await r.text();
  if (!r.ok) {
    let detalhe = '';
    try { const j = JSON.parse(corpo); detalhe = j.error?.message ?? j.message ?? j.errors?.[0]?.details ?? ''; } catch { /* resposta sem JSON */ }
    if (r.status === 401 || r.status === 403) throw new ErroUsuario(`${servico} recusou a chave. Confira em Integrações.${detalhe ? ` (${detalhe})` : ''}`);
    if (r.status === 429) throw new ErroUsuario(`${servico} atingiu o limite de consultas. Aguarde um pouco e tente de novo.`);
    throw new ErroUsuario(`${servico} respondeu com erro ${r.status}.${detalhe ? ` ${detalhe}` : ''}`);
  }
  try { return JSON.parse(corpo) as T; } catch { throw new ErroUsuario(`${servico} mandou uma resposta que não consegui ler.`); }
}
