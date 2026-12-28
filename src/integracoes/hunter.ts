import { pedirJson } from './tipos.ts';
export interface EmailHunter { value: string; first_name: string | null; last_name: string | null; position: string | null; confidence: number }
export async function emailsDoDominio(chave: string, dominio: string): Promise<EmailHunter[]> {
  const r = await pedirJson<{ data?: { emails?: EmailHunter[] } }>(
    `https://api.hunter.io/v2/domain-search?${new URLSearchParams({ domain: dominio, limit: '10', api_key: chave })}`, {}, 'O Hunter');
  return (r.data?.emails ?? []).sort((a, b) => b.confidence - a.confidence);
}
