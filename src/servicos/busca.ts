import { idValido, todos, transacao, um } from '../dados/banco.ts';
import { config } from '../dados/config.ts';
import { acharDuplicado, atualizarLead, criarLeads, etiquetarLeads, leadsConhecidos, obterLeads, ORIGENS, type Lead } from '../dados/leads.ts';
import { registrar } from '../dados/atividades.ts';
import { buscarGoogle } from '../integracoes/google.ts';
import { buscarFoursquare } from '../integracoes/foursquare.ts';
import { buscarHere, buscarSerp, buscarTomtom } from '../integracoes/mapas.ts';
import { buscarOsm, localizar } from '../integracoes/osm.ts';
import { buscarReceita } from '../integracoes/receita.ts';
import { consultarCnpj } from '../integracoes/cnpj.ts';
import { lerSite } from '../integracoes/site.ts';
import { ErroUsuario, type Achado, type Ponto } from '../integracoes/tipos.ts';
import { pontuar } from './pontuacao.ts';
import { enderecoSite, semAcento, telefoneBr, telefoneDeFonte } from './formatos.ts';
import { completarDepois } from './completar.ts';

export const FONTES = ['receita', 'osm', 'google', 'serpapi', 'foursquare', 'here', 'tomtom'] as const;
export type Fonte = (typeof FONTES)[number];
export interface Filtros { dono: string; quantidade: number; site: '' | 'sem' | 'com'; instagram: boolean; telefone: boolean; telefone2: boolean }
export interface Pedido extends Filtros { fonte: Fonte | 'todas'; termo: string; local: string; raio: number; etiqueta_id?: number }
export interface Busca { id: number; fonte: string; termo: string; local: string; raio: number; lat: number; lng: number; total: number; fixada: number; criado_em: string; filtros: Partial<Filtros>; leads: Lead[] }

export function fontesAtivas(): Fonte[] {
  const i = config().integracoes;
  return FONTES.filter((f) => f === 'receita' || f === 'osm' || !!i[f]);
}

/** Junta o mesmo negócio vindo de fontes diferentes, aproveitando o que cada uma sabe. */
export function unir(listas: Achado[][]): Achado[] {
  const saida: Achado[] = [];
  const porNome = new Map<string, Achado[]>(), porTelefone = new Map<string, Achado[]>();
  const guardar = (m: Map<string, Achado[]>, k: string | null, a: Achado) => { if (k) m.set(k, [...(m.get(k) ?? []), a]); };
  for (const a of listas.flat()) {
    const nome = semAcento(a.nome), tel = telefoneBr(a.telefone);
    const combina = (s: Achado) => {
      if (s.cnpj && a.cnpj) return s.cnpj === a.cnpj;
      if (s.lat != null && s.lng != null && a.lat != null && a.lng != null) return Math.abs(s.lat - a.lat) < 0.0015 && Math.abs(s.lng - a.lng) < 0.0015;
      return s.origem !== a.origem; // sem ponto no mapa (Receita): nome ou telefone iguais na mesma cidade bastam
    };
    const igual = [...(porNome.get(nome) ?? []), ...(tel ? porTelefone.get(tel) ?? [] : [])].find(combina);
    if (!igual) { const novo = { ...a }; saida.push(novo); guardar(porNome, nome, novo); guardar(porTelefone, tel, novo); continue; }
    const destino = igual as unknown as Record<string, unknown>;
    if (tel && igual.telefone && !igual.telefone2 && telefoneBr(igual.telefone) !== tel) igual.telefone2 = a.telefone;
    for (const [k, v] of Object.entries(a)) destino[k] ??= v;
  }
  return saida;
}

export const serveAosFiltros = (a: Pick<Achado, 'site' | 'telefone' | 'telefone2' | 'instagram' | 'contato' | 'whatsapp'>, f: Filtros): boolean =>
  (f.site === '' || (f.site === 'com') === !!a.site) && (!f.telefone || !!(a.telefone || a.whatsapp)) && (!f.telefone2 || !!a.telefone2)
  && (!f.instagram || !!a.instagram) && (!f.dono || f.dono.split(/\s+/).every((p) => semAcento(a.contato ?? '').includes(semAcento(p))));

/** Lê o site e a Receita para descobrir Instagram, dono e segundo número antes de filtrar. */
async function completarAchado(a: Achado): Promise<void> {
  if (!a.site) return;
  const d = await lerSite(a.site).catch(() => null);
  if (!d) return;
  a.instagram ??= d.instagram ?? null; a.whatsapp ??= d.whatsapp ?? null; a.email ??= d.email ?? null; a.cnpj ??= d.cnpj ?? null; a.facebook ??= d.facebook ?? null;
  const outro = [d.telefone, d.whatsapp].find((t) => t && t !== telefoneBr(a.telefone));
  if (a.telefone) a.telefone2 ??= outro ?? null; else a.telefone = d.telefone ?? d.whatsapp ?? null;
  if (a.cnpj && !a.contato) {
    const r = await consultarCnpj(a.cnpj).catch(() => null);
    if (r) { a.contato = r.dados.contato; a.cargo = r.dados.cargo; a.razao_social = r.dados.razao_social; }
  }
}
async function emParalelo<T>(itens: T[], quantos: number, prazo: number, f: (x: T) => Promise<void>): Promise<void> {
  const fila = [...itens], fim = Date.now() + prazo;
  const todos = Promise.all(Array.from({ length: quantos }, async () => { while (fila.length && Date.now() < fim) await f(fila.shift()!); }));
  await Promise.race([todos, new Promise((ok) => setTimeout(ok, prazo + 3000))]);
}

function chamar(f: Fonte, p: Pedido, centro: Ponto): Promise<Achado[]> {
  const c = config().integracoes;
  switch (f) {
    case 'receita': return buscarReceita(p.termo, centro, (a) => serveAosFiltros(a, { ...p, instagram: false }), p.quantidade, p.telefone || p.telefone2);
    case 'osm': return buscarOsm(p.termo, centro, p.raio);
    case 'google': return buscarGoogle(c.google, p.termo, centro, p.raio);
    case 'serpapi': return buscarSerp(c.serpapi, p.termo, centro, p.raio);
    case 'foursquare': return buscarFoursquare(c.foursquare, p.termo, centro, p.raio);
    case 'here': return buscarHere(c.here, p.termo, centro, p.raio);
    case 'tomtom': return buscarTomtom(c.tomtom, p.termo, centro, p.raio);
  }
}

export async function novaBusca(p: Pedido): Promise<{ id: number; avisos: string[] }> {
  const ativas = fontesAtivas();
  if (p.fonte !== 'todas' && !ativas.includes(p.fonte)) throw new ErroUsuario(`Para buscar em ${ORIGENS[p.fonte]}, adicione a sua chave em Integrações.`);
  const centro = await localizar(p.local);
  // Fontes de mapa primeiro: quando a mesma empresa aparece em duas, vale o nome da fachada.
  const usar = p.fonte === 'todas' ? [...ativas.filter((f) => f !== 'receita'), 'receita' as const] : [p.fonte];
  const respostas = await Promise.allSettled(usar.map((f) => chamar(f, p, centro)));
  const avisos = respostas.flatMap((r) => (r.status === 'rejected' ? [(r.reason as Error).message] : []));
  const boas = respostas.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!boas.length) throw respostas.find((r) => r.status === 'rejected')!.reason;
  const negocio = config().negocio;
  const nota = (a: Achado) => pontuar(a, negocio).pontos + (a.contato ? 6 : 0) + (a.telefone2 ? 3 : 0) + (a.lat != null ? 4 : 0);
  let achados = unir(boas).map((a) => ({ ...a, telefone: telefoneDeFonte(a.telefone), telefone2: telefoneDeFonte(a.telefone2), site: enderecoSite(a.site) }));
  const encontrados = achados.length;
  achados.sort((a, b) => nota(b) - nota(a));
  // Estes três dados quase nunca vêm do mapa; então o site de cada candidata é lido antes da escolha.
  if (p.instagram || p.telefone2 || p.dono) {
    const candidatas = achados.filter((a) => a.site && !serveAosFiltros(a, p) && serveAosFiltros(a, { ...p, instagram: false, telefone2: false, telefone: false, dono: '' })).slice(0, Math.min(150, p.quantidade * 4));
    await emParalelo(candidatas, 10, 20000, completarAchado);
  }
  achados = achados.filter((a) => serveAosFiltros(a, p)).sort((a, b) => nota(b) - nota(a)).slice(0, p.quantidade);
  const { ids, novos } = await guardarAchados(achados);
  if (p.etiqueta_id && ids.length) await etiquetarLeads(ids, p.etiqueta_id);
  if (achados.length < p.quantidade) avisos.push(achados.length ? `Você pediu ${p.quantidade}. Entre ${encontrados} empresas, ${achados.length} ${achados.length === 1 ? 'bate' : 'batem'} com os filtros.` : `Encontrei ${encontrados} empresas, mas nenhuma bate com todos os filtros. Tire um deles e busque de novo.`);
  const { dono, quantidade, site, instagram, telefone, telefone2 } = p;
  const { id } = (await um<{ id: number }>('INSERT INTO buscas (fonte, termo, local, raio, lat, lng, total, resultados, filtros, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id',
    p.fonte, p.termo, p.local, p.raio, centro.lat, centro.lng, ids.length, JSON.stringify(ids), JSON.stringify({ dono, quantidade, site, instagram, telefone, telefone2 }), new Date().toISOString()))!;
  await registrar('busca', `Busca por ${p.termo} em ${p.local}: ${ids.length} ${ids.length === 1 ? 'lead' : 'leads'}`);
  await completarDepois((await obterLeads(novos)).filter((l) => l.site || (l.lat != null && !l.cidade)).map((l) => l.id));
  return { id, avisos };
}

const MAXIMOS: Partial<Record<keyof Achado, number>> = { cep: 12, uf: 30, site: 500, telefone: 80, telefone2: 80, whatsapp: 80, instagram: 300, facebook: 300, link_mapa: 500, endereco: 400 };
/** Tudo o que a busca encontra vira lead, ainda fora do CRM. Quem já existia só recebe o que faltava. */
export const guardarAchados = (achados: Achado[]): Promise<{ ids: number[]; novos: number[] }> => transacao(async () => {
  const base = await leadsConhecidos(), ordem: (Lead | null)[] = [], criar: Parameters<typeof criarLeads>[0] = [];
  for (const a of achados) {
    const { origem, origem_id: origemId, ...d } = a;
    for (const [k, v] of Object.entries(d)) if (typeof v === 'string' && v.length > (MAXIMOS[k as keyof Achado] ?? 200)) (d as Record<string, unknown>)[k] = null;
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) d.email = null;
    const igual = acharDuplicado(a, origem, origemId, base) as Lead | null;
    if (!igual) { criar.push({ dados: { ...d, nome: a.nome.slice(0, 200) }, origem, origemId, noCrm: false }); ordem.push(null); continue; }
    const falta = Object.fromEntries(Object.entries(d).filter(([k, v]) => v != null && k !== 'nome' && (igual as unknown as Record<string, unknown>)[k] == null));
    if (Object.keys(falta).length) await atualizarLead(igual.id, falta);
    ordem.push(igual);
  }
  const novos = await criarLeads(criar), fila = [...novos];
  return { ids: [...new Set(ordem.map((l) => l?.id ?? fila.shift()!))], novos };
});

export const listarBuscas = () => todos<Omit<Busca, 'leads' | 'filtros' | 'lat' | 'lng'>>('SELECT id, fonte, termo, local, raio, total, fixada, criado_em FROM buscas ORDER BY fixada DESC, id DESC LIMIT 12');
export async function obterBusca(id: number): Promise<Busca | null> {
  const b = idValido(id) ? await um<Omit<Busca, 'leads' | 'filtros'> & { resultados: string; filtros: string }>('SELECT * FROM buscas WHERE id = ?', id) : undefined;
  if (!b) return null;
  const { resultados, filtros, ...resto } = b, ids = JSON.parse(resultados) as number[];
  const mapa = new Map((await obterLeads(ids)).map((l) => [l.id, l]));
  return { ...resto, filtros: JSON.parse(filtros), leads: ids.flatMap((i) => mapa.get(i) ?? []) };
}
