import { ErroUsuario } from '../integracoes/tipos.ts';
import { z } from 'zod';
import { cifrar, decifrar } from '../seguranca/chave.ts';
import { rodar, todos } from './banco.ts';

export const PAGINAS = [
  { id: 'inicio', nome: 'Início', rota: '/', icone: 'house-line' },
  { id: 'buscar', nome: 'Buscar leads', rota: '/buscar', icone: 'map-trifold' },
  { id: 'leads', nome: 'Leads recentes', rota: '/leads', icone: 'user-list' },
  { id: 'crm', nome: 'CRM', rota: '/crm', icone: 'kanban' },
  { id: 'tarefas', nome: 'Tarefas', rota: '/tarefas', icone: 'check-square-offset' },
  { id: 'relatorios', nome: 'Relatórios', rota: '/relatorios', icone: 'chart-bar' },
  { id: 'integracoes', nome: 'Integrações', rota: '/integracoes', icone: 'plugs-connected' },
] as const;

export const REGRAS = {
  telefone: 'Tem telefone', email: 'Tem e-mail', com_site: 'Já tem site', sem_site: 'Ainda não tem site',
  instagram: 'Tem Instagram', nota: 'Bate a nota mínima', avaliacoes: 'Bate o mínimo de avaliações',
  segmento: 'É de um segmento que atendo', cidade: 'Fica em uma cidade que atendo',
} as const;
export type Regra = keyof typeof REGRAS;

const texto = (max: number) => z.string().trim().max(max);
const imagem = z.string().max(4_000_000).regex(/^$|^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Use uma imagem PNG, JPG ou WebP.');
const cor = z.string().regex(/^#[0-9a-f]{6}$/i, 'Cor inválida.');
const peso = z.coerce.number().int().min(0).max(3);
const segredo = z.string().trim().max(300).regex(/^[\x21-\x7e]*$/, 'A chave tem caracteres inválidos.');

const Esquema = z.object({
  sistema: z.object({
    nome: texto(24).min(1, 'O nome não pode ficar vazio.'), logo: imagem, cor,
    tema: z.enum(['escuro', 'claro']), densidade: z.enum(['confortavel', 'compacta']), animacoes: z.boolean(), abertura: z.boolean(),
  }),
  banner: z.object({ titulo: texto(90), texto: texto(220), botao: texto(30), link: texto(200).regex(/^\/(?!\/)/, 'Use um caminho do sistema, como /buscar.'), imagem }),
  inicio: z.object({
    banner: z.boolean(), numeros: z.boolean(), grafico: z.boolean(), oportunidades: z.boolean(), novidades: z.boolean(), tarefas: z.boolean(), leads: z.boolean(), base: z.boolean(),
  }),
  menu: z.array(z.object({ id: z.string(), nome: texto(24).min(1, 'O nome da página não pode ficar vazio.'), visivel: z.boolean() })),
  negocio: z.object({
    meta: z.coerce.number().min(0).max(1e9), segmentos: texto(500), cidades: texto(500),
    nota_min: z.coerce.number().min(0).max(5), avaliacoes_min: z.coerce.number().int().min(0).max(100000),
    pesos: z.record(z.enum(Object.keys(REGRAS) as [Regra, ...Regra[]]), peso),
  }),
  integracoes: z.object({
    google: segredo, serpapi: segredo, foursquare: segredo, here: segredo, tomtom: segredo, hunter: segredo,
    webhook_url: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Informe um endereço http ou https.' })]),
    webhook_segredo: segredo, completar: z.boolean(),
  }),
  dados: z.object({ guardar_buscas: z.coerce.number().int().min(1).max(30), backup: z.boolean() }),
});
export type Config = z.infer<typeof Esquema>;

export const PADRAO: Config = {
  sistema: { nome: 'LeadMap', logo: '', cor: '#6d35d8', tema: 'escuro', densidade: 'confortavel', animacoes: true, abertura: true },
  banner: { titulo: '', texto: '', botao: 'Buscar leads', link: '/buscar', imagem: '' },
  inicio: { banner: true, numeros: true, grafico: true, oportunidades: true, novidades: true, tarefas: true, leads: true, base: true },
  menu: PAGINAS.map((p) => ({ id: p.id, nome: p.nome, visivel: true })),
  negocio: {
    meta: 0, segmentos: '', cidades: '', nota_min: 4, avaliacoes_min: 10,
    pesos: { telefone: 3, email: 1, com_site: 0, sem_site: 3, instagram: 1, nota: 1, avaliacoes: 1, segmento: 2, cidade: 2 },
  },
  integracoes: { google: '', serpapi: '', foursquare: '', here: '', tomtom: '', hunter: '', webhook_url: '', webhook_segredo: '', completar: true },
  dados: { guardar_buscas: 30, backup: true },
};

/** Estas chaves são cifradas antes de ir para o banco e nunca voltam para a tela nem para a exportação. */
export const SEGREDOS = ['google', 'serpapi', 'foursquare', 'here', 'tomtom', 'hunter', 'webhook_segredo'] as const;
const trocarSegredos = (v: Record<string, unknown>, f: (s: string) => string) => ({ ...v, ...Object.fromEntries(SEGREDOS.filter((k) => v[k]).map((k) => [k, f(String(v[k]))])) });
const abrir = (s: string) => { try { return decifrar(s).toString('utf8'); } catch { console.error('Uma chave de integração não abriu. Cadastre de novo em Integrações.'); return ''; } };
async function gravar(secao: string, valor: unknown): Promise<void> {
  const v = secao === 'integracoes' ? trocarSegredos(valor as Record<string, unknown>, cifrar) : valor;
  await rodar('INSERT INTO config VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', secao, JSON.stringify(v));
}

let atual: Config = structuredClone(PADRAO);
/** Lê as configurações do banco. Roda no começo de cada pedido; durante ele, `config()` responde na hora. */
export async function carregarConfig(): Promise<void> {
  const base = structuredClone(PADRAO) as unknown as Record<string, unknown>;
  for (const { chave, valor } of await todos<{ chave: string; valor: string }>('SELECT * FROM config')) {
    if (!(chave in base)) continue;
    const lido = JSON.parse(valor);
    base[chave] = Array.isArray(lido) ? lido : { ...(base[chave] as object), ...(chave === 'integracoes' ? trocarSegredos(lido, abrir) : lido) };
  }
  // Páginas que saíram do sistema somem do menu; páginas novas entram no fim.
  const menu = (base.menu as Config['menu']).filter((m) => PAGINAS.some((p) => p.id === m.id));
  base.menu = [...menu, ...PAGINAS.filter((p) => !menu.some((m) => m.id === p.id)).map((p) => ({ id: p.id, nome: p.nome, visivel: true }))];
  const r = Esquema.safeParse(base);
  atual = r.success ? r.data : structuredClone(PADRAO);
}
export const config = (): Config => atual;

export async function salvarConfig(secao: string, campo: string, valor: unknown): Promise<void> {
  const novo = structuredClone(atual) as unknown as Record<string, Record<string, unknown>>;
  const alvo = Object.hasOwn(novo, secao) ? novo[secao]! : null;
  if (!alvo) throw new ErroUsuario('Configuração desconhecida.');
  if (secao === 'negocio' && Object.hasOwn(REGRAS, campo)) (alvo.pesos as Record<string, unknown>)[campo] = valor;
  else if (secao !== 'menu' && Object.hasOwn(alvo, campo) && campo !== 'pesos') alvo[campo] = valor;
  else throw new ErroUsuario('Configuração desconhecida.');
  const certo = Esquema.parse(novo);
  await gravar(secao, certo[secao as keyof Config]);
  atual = certo;
}
export async function salvarSecao(secao: 'integracoes', valor: Config['integracoes']): Promise<void> { await gravar(secao, valor); }

export async function salvarMenu(menu: unknown): Promise<void> {
  const lista = Esquema.shape.menu.parse(menu);
  const ids = new Set(lista.map((m) => m.id));
  if (ids.size !== PAGINAS.length || PAGINAS.some((p) => !ids.has(p.id))) throw new ErroUsuario('Menu inválido.');
  await gravar('menu', lista);
  atual = { ...atual, menu: lista };
}
