import { config } from '../dados/config.ts';
import { rodar, um } from '../dados/banco.ts';
import { atualizarLead, conferirCampo, obterLead } from '../dados/leads.ts';
import { registrar } from '../dados/atividades.ts';
import { lerSite } from '../integracoes/site.ts';
import { consultarCnpj } from '../integracoes/cnpj.ts';
import { enderecoDoPonto } from '../integracoes/osm.ts';
import { emailsDoDominio } from '../integracoes/hunter.ts';
import { acharInstagram } from '../integracoes/mapas.ts';
import { depoisDaResposta } from './depois.ts';
import { dominio, enderecoSite, telefoneBr } from './formatos.ts';

const NOMES: Record<string, string> = { email: 'e-mail', whatsapp: 'WhatsApp', telefone: 'telefone', telefone2: 'segundo telefone', instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', cnpj: 'CNPJ', razao_social: 'razão social', contato: 'nome do dono', cargo: 'cargo', endereco: 'endereço', bairro: 'bairro', cidade: 'cidade', uf: 'estado', cep: 'CEP' };

/** Completa só o que está vazio. O que a pessoa digitou nunca é trocado. */
export async function completarLead(id: number, manual = false): Promise<{ novos: string[]; avisos: string[] }> {
  const novos: string[] = [], avisos: string[] = [];
  const juntar = async (dados: Record<string, unknown>) => {
    const lead = await obterLead(id) as unknown as Record<string, unknown> | null;
    if (!lead) return;
    // Dado de fora em formato inválido é ignorado sem perder os outros.
    const bons = Object.entries(dados).filter(([k, v]) => v && !lead[k] && NOMES[k] && conferirCampo(k, v));
    if (!bons.length) return;
    await atualizarLead(id, Object.fromEntries(bons));
    novos.push(...bons.map(([k]) => NOMES[k]!));
  };
  const tentar = async (nome: string, f: () => Promise<void>) => { try { await f(); } catch (e) { avisos.push(`${nome}: ${(e as Error).message}`); } };

  const lead = await obterLead(id);
  if (!lead) return { novos, avisos };
  if (lead.lat != null && lead.lng != null && (!lead.cidade || !lead.endereco)) {
    await tentar('Endereço', async () => juntar(await enderecoDoPonto(lead.lat!, lead.lng!)));
  }
  const site = enderecoSite(lead.site);
  if (site) await tentar('Site', async () => {
    const d = await lerSite(site), atual = await obterLead(id);
    // Um telefone diferente do que já existe vira o segundo número.
    const extra = [d.telefone, d.whatsapp].find((t) => t && ![atual?.telefone, atual?.whatsapp].some((x) => telefoneBr(x) === t));
    await juntar({ ...d, telefone2: atual?.telefone ? extra : undefined });
  });
  const serp = config().integracoes.serpapi;
  const meio = await obterLead(id);
  if (manual && serp && !meio?.instagram) await tentar('SerpApi', async () => juntar({ instagram: await acharInstagram(serp, lead.nome, meio?.cidade ?? '') }));
  const chave = config().integracoes.hunter;
  if (chave && site && !meio?.email) {
    await tentar('Hunter', async () => {
      const [m] = await emailsDoDominio(chave, dominio(site));
      if (m) await juntar({ email: m.value, contato: [m.first_name, m.last_name].filter(Boolean).join(' '), cargo: m.position });
    });
  }
  const fim = await obterLead(id), cnpj = fim?.cnpj;
  if (cnpj && (!fim.razao_social || !fim.contato) && lead.origem !== 'receita') await tentar('Receita Federal', async () => juntar((await consultarCnpj(cnpj)).dados));
  if (novos.length) await registrar('completado', `Dados encontrados: ${[...new Set(novos)].join(', ')}`, id);
  return { novos: [...new Set(novos)], avisos };
}

const LIMITE = 240000;
/** Quantos ainda estão na fila. Fica no banco porque a nuvem pode atender cada pedido em uma máquina diferente. */
export const emFila = async (): Promise<number> => (await um<{ n: number }>('SELECT count(*) AS n FROM leads WHERE completar_em > ?', new Date(Date.now() - LIMITE).toISOString()))!.n;
/** Até quatro leads ao mesmo tempo: rápido sem sobrecarregar ninguém. */
export async function completarDepois(ids: number[], forcar = false): Promise<void> {
  if (!ids.length || (!forcar && !config().integracoes.completar)) return;
  await rodar('UPDATE leads SET completar_em = ? WHERE id = ANY(?::int[])', new Date().toISOString(), ids);
  depoisDaResposta(async () => {
    const fila = [...ids], fim = Date.now() + LIMITE;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (fila.length && Date.now() < fim) {
        const id = fila.shift()!;
        await completarLead(id).catch((e: Error) => console.warn(`Completar lead ${id}: ${e.message}`));
        await rodar('UPDATE leads SET completar_em = NULL WHERE id = ?', id);
      }
    }));
    if (fila.length) await rodar('UPDATE leads SET completar_em = NULL WHERE id = ANY(?::int[])', fila);
  });
}
