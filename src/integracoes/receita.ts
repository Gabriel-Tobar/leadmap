import { AGENTE } from '../ambiente.ts';
import { digitos, semAcento, telefoneDeFonte } from '../servicos/formatos.ts';
import { titulo } from './cnpj.ts';
import { acharSegmento } from './segmentos.ts';
import { ErroUsuario, pedirJson, type Achado, type Ponto } from './tipos.ts';

const CAB = { 'User-Agent': AGENTE };
const IBGE = 'https://servicodados.ibge.gov.br/api';
interface Empresa {
  cnpj: string; razao_social: string; nome_fantasia?: string; cnae_fiscal_descricao?: string; descricao_situacao_cadastral?: string;
  ddd_telefone_1?: string; ddd_telefone_2?: string; email?: string | null; descricao_tipo_de_logradouro?: string; logradouro?: string; numero?: string;
  bairro?: string; municipio?: string; uf?: string; cep?: string; codigo_natureza_juridica?: number; qsa?: { nome_socio: string; qualificacao_socio?: string }[];
}

const municipios = new Map<string, { id: number; nome: string }[]>();
async function codigoMunicipio(uf: string, cidade: string): Promise<number> {
  const lista = municipios.get(uf) ?? await pedirJson<{ id: number; nome: string }[]>(`${IBGE}/v1/localidades/estados/${uf}/municipios`, { headers: CAB }, 'O IBGE');
  municipios.set(uf, lista);
  const m = lista.find((x) => semAcento(x.nome) === semAcento(cidade));
  if (!m) throw new ErroUsuario(`O IBGE não reconheceu a cidade "${cidade}".`);
  return m.id;
}

let atividades: { id: string; texto: string }[] | null = null;
/** Nicho fora da lista pronta: procura o termo nas atividades econômicas do IBGE. */
async function codigosAtividade(termo: string): Promise<string[]> {
  const pronto = acharSegmento(termo);
  if (pronto) return pronto.segmento.cnae;
  atividades ??= (await pedirJson<{ id: string; descricao: string; atividades?: string[] }[]>(`${IBGE}/v2/cnae/subclasses`, { headers: CAB }, 'O IBGE'))
    .map((s) => ({ id: s.id, texto: semAcento([s.descricao, ...(s.atividades ?? [])].join(' | ')) }));
  const t = semAcento(termo).replace(/s$/, '');
  return atividades.filter((a) => a.texto.includes(t)).sort((a, b) => a.texto.indexOf(t) - b.texto.indexOf(t)).slice(0, 5).map((a) => a.id);
}

async function pagina(q: URLSearchParams, fim: number): Promise<{ data: Empresa[]; cursor?: string }> {
  let url = `https://minhareceita.org/?${q}`;
  let job = '';
  for (;;) {
    const r = await fetch(url, { headers: CAB, signal: AbortSignal.timeout(20000) }).catch(() => { throw new ErroUsuario('Não consegui falar com a base da Receita Federal.'); });
    if (r.status === 200) return await r.json() as { data: Empresa[]; cursor?: string };
    if (r.status !== 202 && r.status !== 503) throw new ErroUsuario(`A base da Receita Federal respondeu com erro ${r.status}.`);
    job ||= ((await r.json().catch(() => ({}))) as { job?: string }).job ?? '';
    if (job) url = `https://minhareceita.org/?job=${encodeURIComponent(job)}`;
    const espera = (Number(r.headers.get('retry-after')) || 5) * 1000 // o serviço é gratuito e pede este intervalo;
    if (Date.now() + espera > fim) throw new ErroUsuario('A base da Receita Federal está demorando. Tente de novo em um minuto.');
    await new Promise((ok) => setTimeout(ok, espera));
  }
}

/** O registro de empresário individual traz o CPF no fim do nome; ele é retirado. */
const semCpf = (s: string) => s.replace(/\s*[\d.\-/]{8,}\s*/g, ' ').trim();

/** Empresas ativas por atividade e cidade, com o nome do dono e até dois telefones. */
export async function buscarReceita(termo: string, centro: Ponto, serve: (a: Achado) => boolean, quantidade: number, comTelefone: boolean): Promise<Achado[]> {
  if (!centro.uf || !centro.cidade) throw new ErroUsuario('Para usar a Receita Federal, informe cidade e estado, como "Campinas, SP".');
  const [municipio, cnaes] = await Promise.all([codigoMunicipio(centro.uf, centro.cidade), codigosAtividade(termo)]);
  if (!cnaes.length) throw new ErroUsuario(`Nenhuma atividade da Receita Federal combina com "${termo}".`);
  // Cafeteria e lanchonete têm o mesmo código na Receita; o nome desempata.
  const segmento = acharSegmento(termo);
  const especifico = segmento?.nome ?? (segmento?.segmento.nome === 'Cafeteria' ? 'caf' : null);
  const fim = Date.now() + 50000;
  const q = new URLSearchParams({ uf: centro.uf, municipio: String(municipio), cnae_fiscal: cnaes.join(','), limit: '1024' });
  // A Receita quase nunca mostra o telefone de MEI e empresário individual: com telefone obrigatório, pede só sociedades.
  if (comTelefone) q.set('natureza_juridica', '2062,2305,2313,2240,2232,2054');
  const achados: Achado[] = [];
  for (let i = 0; i < 3; i++) {
    let r;
    try { r = await pagina(q, fim); } catch (e) { if (i) break; throw e; }
    for (const e of r.data ?? []) {
      if (e.descricao_situacao_cadastral !== 'ATIVA') continue;
      const socio = e.qsa?.find((s) => /administrador|titular|presidente|diretor/i.test(s.qualificacao_socio ?? '')) ?? e.qsa?.[0];
      const individual = e.codigo_natureza_juridica === 2135;
      const nome = titulo(semCpf(e.nome_fantasia || '') || semCpf(e.razao_social)) || 'Sem nome';
      if (especifico && !semAcento(`${e.nome_fantasia} ${e.razao_social}`).includes(especifico)) continue;
      if (centro.bairro && semAcento(e.bairro ?? '') !== semAcento(centro.bairro)) continue;
      const tels = [e.ddd_telefone_1, e.ddd_telefone_2].map(telefoneDeFonte).filter((t): t is string => !!t);
      achados.push({
        origem: 'receita', origem_id: digitos(e.cnpj), nome, categoria: acharSegmento(termo)?.segmento.nome ?? e.cnae_fiscal_descricao ?? null,
        contato: titulo(socio?.nome_socio) ?? (individual ? titulo(semCpf(e.razao_social)) : null), cargo: socio?.qualificacao_socio ?? (individual ? 'Titular' : null),
        cnpj: digitos(e.cnpj), razao_social: semCpf(e.razao_social), telefone: tels[0] ?? null, telefone2: tels[1] && tels[1] !== tels[0] ? tels[1] : null,
        email: e.email?.toLowerCase() || null, site: null, instagram: null,
        endereco: titulo([[e.descricao_tipo_de_logradouro, e.logradouro].filter(Boolean).join(' '), e.numero].filter(Boolean).join(', ')), bairro: titulo(e.bairro),
        cidade: titulo(e.municipio), uf: e.uf ?? null, cep: e.cep ?? null, lat: null, lng: null, nota: null, avaliacoes: null, link_mapa: null,
      });
    }
    if (!r.cursor || (r.data?.length ?? 0) < 1024 || achados.filter(serve).length >= quantidade * 2 || Date.now() > fim - 18000) break;
    q.set('cursor', r.cursor);
  }
  return achados;
}
/** Consulta leve para o botão Testar. */
export const testarReceita = () => codigoMunicipio('PR', 'Curitiba').then(() => pedirJson('https://minhareceita.org/00000000000191', { headers: CAB }, 'A base da Receita Federal'));
