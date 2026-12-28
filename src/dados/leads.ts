import { ErroUsuario } from '../integracoes/tipos.ts';
import { z } from 'zod';
import { idValido, rodar, todos, transacao, um } from './banco.ts';
import { config } from './config.ts';
import { registrar } from './atividades.ts';
import { avisarWebhook } from '../integracoes/webhook.ts';
import { cnpjValido, digitos, formatarTelefone, lerValor, semAcento, telefoneBr } from '../servicos/formatos.ts';
import { pontuar } from '../servicos/pontuacao.ts';

export interface Etiqueta { id: number; nome: string; cor: string; coluna_id: number | null }
export interface Coluna { id: number; nome: string; cor: string; tipo: 'aberto' | 'ganho' | 'perdido'; limite: number | null; posicao: number }
export interface Campo { id: number; nome: string; tipo: 'texto' | 'numero' | 'data' | 'lista' | 'sim_nao'; opcoes: string[]; posicao: number }
export interface Lead {
  id: number; nome: string; contato: string | null; cargo: string | null; telefone: string | null; telefone2: string | null; whatsapp: string | null;
  email: string | null; site: string | null; instagram: string | null; facebook: string | null; linkedin: string | null;
  cnpj: string | null; razao_social: string | null; categoria: string | null; endereco: string | null; bairro: string | null;
  cidade: string | null; uf: string | null; cep: string | null; lat: number | null; lng: number | null; nota: number | null;
  avaliacoes: number | null; link_mapa: string | null; valor: number; temperatura: 'frio' | 'morno' | 'quente';
  observacoes: string | null; extras: Record<string, string>; origem: string; origem_id: string | null; coluna_id: number; no_crm: number; crm_em: string | null;
  posicao: number; criado_em: string; atualizado_em: string; movido_em: string; fechado_em: string | null;
  ultimo_contato: string | null; excluido_em: string | null;
  etiquetas: Etiqueta[]; pontos: number; coluna: Coluna; proxima_tarefa: string | null;
}

export const ORIGENS: Record<string, string> = {
  receita: 'Receita Federal', osm: 'OpenStreetMap', google: 'Google Maps', serpapi: 'SerpApi', foursquare: 'Foursquare', here: 'HERE', tomtom: 'TomTom', cnpj: 'Consulta de CNPJ',
  csv: 'Planilha', manual: 'Cadastro manual', exemplo: 'Exemplo',
};

const t = (max = 200) => z.string().max(max).nullish().transform((v) => v?.trim() || null);
const telefone = t(80).transform((v) => (v ? formatarTelefone(v) : null));
const EsquemaLead = z.object({
  nome: z.string({ error: 'Informe o nome do lead.' }).trim().min(1, 'O nome não pode ficar vazio.').max(200),
  contato: t(), cargo: t(), telefone, telefone2: telefone, whatsapp: telefone,
  email: t().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'E-mail inválido.'),
  site: t(500), instagram: t(300), facebook: t(300), linkedin: t(300),
  cnpj: t(20).transform((v) => (v ? digitos(v) : null)).refine((v) => !v || cnpjValido(v), 'CNPJ inválido.'),
  razao_social: t(), categoria: t(), endereco: t(400), bairro: t(), cidade: t(), uf: t(30), cep: t(12),
  lat: z.number().min(-90).max(90).nullish(), lng: z.number().min(-180).max(180).nullish(),
  nota: z.number().min(0).max(5).nullish(), avaliacoes: z.number().int().min(0).nullish(), link_mapa: t(500),
  valor: z.union([z.string(), z.number()]).transform(lerValor),
  temperatura: z.enum(['frio', 'morno', 'quente']), observacoes: t(10000),
});
export type NovoLead = Partial<z.input<typeof EsquemaLead>> & { nome: string };
export const CAMPOS_LEAD = Object.keys(EsquemaLead.shape);

export const listarColunas = (): Promise<Coluna[]> => todos('SELECT * FROM colunas ORDER BY posicao, id');
export const listarEtiquetas = (): Promise<Etiqueta[]> => todos('SELECT * FROM etiquetas ORDER BY lower(nome)');
export const listarCampos = async (): Promise<Campo[]> => (await todos<Omit<Campo, 'opcoes'> & { opcoes: string }>('SELECT * FROM campos ORDER BY posicao, id'))
  .map((c) => ({ ...c, opcoes: JSON.parse(c.opcoes) }));

type Linha = Omit<Lead, 'extras' | 'etiquetas' | 'pontos' | 'coluna'> & { extras: string };
async function montar(linhas: Linha[]): Promise<Lead[]> {
  if (!linhas.length) return [];
  const so = linhas.length < 50 ? linhas.map((l) => l.id) : null;
  const [todas, ligadas] = await Promise.all([listarColunas(), todos<Etiqueta & { lead_id: number }>(
    `SELECT le.lead_id, e.* FROM lead_etiquetas le JOIN etiquetas e ON e.id = le.etiqueta_id ${so ? 'WHERE le.lead_id = ANY(?::int[]) ' : ''}ORDER BY lower(e.nome)`, ...(so ? [so] : []))]);
  const colunas = new Map(todas.map((c) => [c.id, c]));
  const etiquetas = new Map<number, Etiqueta[]>();
  for (const e of ligadas) {
    const l = etiquetas.get(e.lead_id) ?? [];
    l.push({ id: e.id, nome: e.nome, cor: e.cor, coluna_id: e.coluna_id });
    etiquetas.set(e.lead_id, l);
  }
  const negocio = config().negocio;
  return linhas.map((l) => ({
    ...l, extras: JSON.parse(l.extras), etiquetas: etiquetas.get(l.id) ?? [],
    coluna: colunas.get(l.coluna_id)!, pontos: pontuar(l, negocio).pontos,
  }));
}
const SELECIONAR = `SELECT l.*, (SELECT min(t.vence_em) FROM tarefas t WHERE t.lead_id = l.id AND t.concluida_em IS NULL) AS proxima_tarefa FROM leads l`;

export const listarLeads = async (): Promise<Lead[]> => montar(await todos(`${SELECIONAR} WHERE l.excluido_em IS NULL ORDER BY l.criado_em DESC, l.id DESC`));
export const leadsDoQuadro = async (): Promise<Lead[]> => montar(await todos(`${SELECIONAR} WHERE l.excluido_em IS NULL AND l.no_crm = 1 ORDER BY l.posicao, l.id DESC`));
export const obterLeads = async (ids: number[]): Promise<Lead[]> => montar(await todos(`${SELECIONAR} WHERE l.id = ANY(?::int[]) AND l.excluido_em IS NULL`, ids.filter(idValido)));
export const obterLead = async (id: number): Promise<Lead | null> => (await obterLeads([id]))[0] ?? null;

export interface FiltroLeads { q?: string; origem?: string; etiqueta?: string; coluna?: string; contato?: string; ordem?: string }
export async function filtrarLeads(f: FiltroLeads): Promise<Lead[]> {
  const q = semAcento(f.q ?? '');
  const qd = digitos(f.q);
  const leads = (await listarLeads()).filter((l) =>
    (!q || semAcento([l.nome, l.contato, l.email, l.cidade, l.bairro, l.categoria, l.razao_social].join(' ')).includes(q)
      || (qd.length >= 4 && digitos([l.telefone, l.telefone2, l.whatsapp, l.cnpj].join(' ')).includes(qd)))
    && (!f.origem || l.origem === f.origem)
    && (!f.coluna || (f.coluna === 'fora' ? !l.no_crm : !!l.no_crm && l.coluna_id === Number(f.coluna)))
    && (!f.etiqueta || l.etiquetas.some((e) => e.id === Number(f.etiqueta)))
    && (!f.contato
      || (f.contato === 'telefone' && !!(l.telefone || l.whatsapp)) || (f.contato === 'email' && !!l.email)
      || (f.contato === 'telefone2' && !!l.telefone2) || (f.contato === 'instagram' && !!l.instagram) || (f.contato === 'dono' && !!l.contato) || (f.contato === 'com_site' && !!l.site)
      || (f.contato === 'sem_site' && !l.site) || (f.contato === 'sem_contato' && !l.ultimo_contato)));
  const texto = (a: string | null, b: string | null) => (a ?? '\uffff').localeCompare(b ?? '\uffff', 'pt-BR');
  if (f.ordem === 'pontos') leads.sort((a, b) => b.pontos - a.pontos);
  if (f.ordem === 'nome') leads.sort((a, b) => texto(a.nome, b.nome));
  if (f.ordem === 'cidade') leads.sort((a, b) => texto(a.cidade, b.cidade));
  if (f.ordem === 'valor') leads.sort((a, b) => b.valor - a.valor);
  return leads;
}

type Conhecido = Pick<Lead, 'id' | 'nome' | 'telefone' | 'whatsapp' | 'cidade' | 'cnpj' | 'lat' | 'lng' | 'origem' | 'origem_id'>;
/** Só o necessário para reconhecer repetidos. */
export const leadsConhecidos = (): Promise<Lead[]> => todos('SELECT * FROM leads WHERE excluido_em IS NULL ORDER BY criado_em DESC, id DESC');
/** Procura o mesmo negócio já salvo: pelo código da fonte, CNPJ, telefone, ou nome + cidade. */
export function acharDuplicado(l: { nome: string; telefone?: string | null; cidade?: string | null; cnpj?: string | null; lat?: number | null; lng?: number | null }, origem: string | undefined, origemId: string | null | undefined, base: Conhecido[]): Conhecido | null {
  const tel = telefoneBr(l.telefone);
  const nome = semAcento(l.nome);
  return base.find((x) => {
    if (origemId && x.origem === origem && x.origem_id === origemId) return true;
    if (l.cnpj && x.cnpj === digitos(l.cnpj)) return true;
    if (semAcento(x.nome) !== nome) return false;
    if (tel && (telefoneBr(x.telefone) === tel || telefoneBr(x.whatsapp) === tel)) return true;
    if (l.lat != null && l.lng != null && x.lat != null && x.lng != null) return Math.abs(x.lat - l.lat) < 0.002 && Math.abs(x.lng - l.lng) < 0.002;
    return !!l.cidade && semAcento(x.cidade ?? '') === semAcento(l.cidade);
  }) ?? null;
}

export interface OpcoesLead { origem?: string; origemId?: string | null; colunaId?: number; noCrm?: boolean }
export type Preparado = Record<string, unknown>;
/** Confere os dados sem gravar. Dado inválido lança ZodError. */
export const conferirLead = (dados: NovoLead) => EsquemaLead.partial().required({ nome: true }).parse(dados);
export const conferirCampo = (k: string, v: unknown): boolean => CAMPOS_LEAD.includes(k) && EsquemaLead.partial().safeParse({ [k]: v }).success;
/** Grava vários de uma vez, em um único comando. Devolve os números na mesma ordem. */
export async function criarLeads(lista: ({ dados: NovoLead } & OpcoesLead)[]): Promise<number[]> {
  if (!lista.length) return [];
  const agora = new Date().toISOString(), colunas = await listarColunas();
  const topo = new Map((await todos<{ coluna_id: number; p: number }>('SELECT coluna_id, min(posicao) AS p FROM leads GROUP BY coluna_id')).map((x) => [x.coluna_id, x.p]));
  const linhas = lista.map(({ dados, origem = 'manual', origemId = null, colunaId, noCrm = true }) => {
    const coluna = colunas.find((c) => c.id === colunaId) ?? colunas[0]!, posicao = (topo.get(coluna.id) ?? 1) - 1;
    topo.set(coluna.id, posicao);
    return {
      valor: 0, temperatura: 'morno', extras: '{}', ...JSON.parse(JSON.stringify(conferirLead(dados))) as object, origem, origem_id: origemId, coluna_id: coluna.id, no_crm: noCrm ? 1 : 0,
      crm_em: noCrm ? agora : null, posicao, criado_em: agora, atualizado_em: agora, movido_em: agora, fechado_em: coluna.tipo === 'aberto' ? null : agora,
    };
  });
  const nomes = [...CAMPOS_LEAD, 'extras', 'origem', 'origem_id', 'coluna_id', 'no_crm', 'crm_em', 'posicao', 'criado_em', 'atualizado_em', 'movido_em', 'fechado_em'].join(',');
  // O número sai antes da gravação, para devolver cada um na ordem do pedido.
  const ids = (await todos<{ id: number }>("SELECT nextval(pg_get_serial_sequence('leads', 'id'))::int AS id FROM generate_series(1, ?::int)", linhas.length)).map((x) => x.id);
  await rodar(`INSERT INTO leads (id,${nomes}) SELECT id,${nomes} FROM json_populate_recordset(NULL::leads, ?::json)`, JSON.stringify(linhas.map((l, i) => ({ ...l, id: ids[i] }))).replaceAll('\\u0000', ''));
  return ids;
}
export async function criarLead(dados: NovoLead, o: OpcoesLead = {}): Promise<number> {
  const [id] = await criarLeads([{ dados, ...o }]) as [number];
  await registrar('criado', `Entrou pela fonte ${ORIGENS[o.origem ?? 'manual'] ?? o.origem}`, id);
  avisarWebhook('lead.criado', await obterLeads([id]));
  return id;
}

export async function atualizarLead(id: number, dados: Record<string, unknown>): Promise<void> {
  const atual = idValido(id) ? await um<{ extras: string }>('SELECT extras FROM leads WHERE id = ? AND excluido_em IS NULL', id) : undefined;
  if (!atual) throw new ErroUsuario('Este lead não existe mais.');
  const extras: Record<string, string> = {}, fixos: Record<string, unknown> = {};
  const campos = Object.keys(dados).some((k) => k.startsWith('extra_')) ? new Map((await listarCampos()).map((c) => [`extra_${c.id}`, c])) : new Map<string, Campo>();
  for (const [k, v] of Object.entries(dados)) {
    if (campos.has(k)) extras[campos.get(k)!.id] = String(v ?? '').slice(0, 2000);
    else if (CAMPOS_LEAD.includes(k)) fixos[k] = v;
    else throw new ErroUsuario(`Campo desconhecido: ${k}`);
  }
  const v = EsquemaLead.partial().parse(fixos) as Record<string, unknown>;
  const nomes = Object.keys(fixos).filter((k) => v[k] !== undefined);
  await rodar(`UPDATE leads SET ${[...nomes.map((n) => `${n} = ?`), 'extras = (extras::jsonb || ?::jsonb)::text', 'atualizado_em = ?'].join(', ')} WHERE id = ?`,
    ...nomes.map((n) => v[n]), JSON.stringify(extras), new Date().toISOString(), id);
}

/** Coloca os leads na coluna, antes de outro cartão (ou no fim, quando `antesDe` é nulo). Quem estava fora entra no CRM. */
export const moverLeads = (pedidos: number[], colunaId: number, antesDe: number | null = null): Promise<void> => transacao(async () => {
  const coluna = (await listarColunas()).find((c) => c.id === colunaId);
  const achados = await todos<{ id: number; no_crm: number; coluna_id: number; de: string }>('SELECT l.id, l.no_crm, l.coluna_id, c.nome AS de FROM leads l JOIN colunas c ON c.id = l.coluna_id WHERE l.id = ANY(?::int[]) AND l.excluido_em IS NULL', pedidos);
  if (!coluna || !achados.length) throw new ErroUsuario('Este lead ou esta coluna não existe mais.');
  const ids = pedidos.filter((id) => achados.some((a) => a.id === id));
  const fixos = (await todos<{ id: number }>('SELECT id FROM leads WHERE coluna_id = ? AND excluido_em IS NULL AND id <> ALL(?::int[]) ORDER BY posicao, id DESC', colunaId, ids)).map((l) => l.id);
  const i = antesDe === null ? -1 : fixos.indexOf(antesDe);
  const ordem = i < 0 ? [...fixos, ...ids] : [...fixos.slice(0, i), ...ids, ...fixos.slice(i)];
  await rodar('UPDATE leads l SET posicao = x.p FROM unnest(?::int[]) WITH ORDINALITY AS x(id, p) WHERE l.id = x.id AND l.posicao <> x.p', ordem);
  const agora = new Date().toISOString(), fechado = coluna.tipo === 'aberto' ? null : agora;
  const novos = achados.filter((a) => !a.no_crm).map((a) => a.id), mudaram = achados.filter((a) => a.no_crm && a.coluna_id !== colunaId);
  if (novos.length) {
    await rodar('UPDATE leads SET no_crm = 1, crm_em = ?, coluna_id = ?, movido_em = ?, atualizado_em = ?, fechado_em = ? WHERE id = ANY(?::int[])', agora, colunaId, agora, agora, fechado, novos);
    await rodar("INSERT INTO atividades (lead_id, tipo, texto, criado_em) SELECT id, 'criado', ?, ? FROM unnest(?::int[]) AS id", `Entrou no CRM em ${coluna.nome}`, agora, novos);
    avisarWebhook('lead.criado', await obterLeads(novos));
  }
  if (mudaram.length) {
    const m = mudaram.map((a) => a.id);
    await rodar('UPDATE leads SET coluna_id = ?, movido_em = ?, atualizado_em = ?, fechado_em = ? WHERE id = ANY(?::int[])', colunaId, agora, agora, fechado, m);
    await rodar('INSERT INTO atividades (lead_id, tipo, texto, criado_em) SELECT x.id, ?, x.texto, ? FROM unnest(?::int[], ?::text[]) AS x(id, texto)', coluna.tipo === 'aberto' ? 'movido' : coluna.tipo, agora, m, mudaram.map((a) => `Foi de ${a.de} para ${coluna.nome}`));
    avisarWebhook('lead.movido', await obterLeads(m));
  }
});

export const excluirLeads = (ids: number[]): Promise<number> => rodar('UPDATE leads SET excluido_em = ? WHERE id = ANY(?::int[]) AND excluido_em IS NULL', new Date().toISOString(), ids);
/** Traz de volta, menos quem já foi encontrado de novo por uma busca. */
export const restaurarLeads = (ids: number[]): Promise<number> => rodar(`UPDATE leads l SET excluido_em = NULL WHERE l.id = ANY(?::int[]) AND l.excluido_em IS NOT NULL
  AND (l.origem_id IS NULL OR (NOT EXISTS (SELECT 1 FROM leads o WHERE o.origem = l.origem AND o.origem_id = l.origem_id AND o.excluido_em IS NULL)
    AND l.id = (SELECT max(o.id) FROM leads o WHERE o.origem = l.origem AND o.origem_id = l.origem_id AND o.id = ANY(?::int[]))))`, ids, ids);
/** Colocar uma etiqueta leva os leads para a coluna ligada a ela, e é assim que um lead pesquisado entra no CRM. */
export const etiquetarLeads = (ids: number[], etiquetaId: number): Promise<void> => transacao(async () => {
  const etiqueta = await um<Etiqueta>('SELECT * FROM etiquetas WHERE id = ?', etiquetaId);
  const leads = await todos<{ id: number; no_crm: number; coluna_id: number }>('SELECT id, no_crm, coluna_id FROM leads WHERE id = ANY(?::int[]) AND excluido_em IS NULL', ids);
  if (!etiqueta || !leads.length) throw new ErroUsuario('Este lead ou esta etiqueta não existe mais.');
  const novas = new Set((await todos<{ lead_id: number }>('INSERT INTO lead_etiquetas (lead_id, etiqueta_id) SELECT id, ?::int FROM unnest(?::int[]) AS id ON CONFLICT DO NOTHING RETURNING lead_id', etiquetaId, leads.map((l) => l.id))).map((x) => x.lead_id));
  const mover = leads.filter((l) => !l.no_crm || (novas.has(l.id) && etiqueta.coluna_id && etiqueta.coluna_id !== l.coluna_id)).map((l) => l.id);
  if (mover.length) await moverLeads(ids.filter((i) => mover.includes(i)), etiqueta.coluna_id ?? (await listarColunas())[0]!.id);
});
export const tirarEtiqueta = (leadId: number, etiquetaId: number): Promise<number> => rodar('DELETE FROM lead_etiquetas WHERE lead_id = ? AND etiqueta_id = ?', leadId, etiquetaId);
/** Quantidades por coluna contam só quem está no CRM. */
export const noFunil = (leads: Lead[]): Lead[] => leads.filter((l) => l.no_crm);
