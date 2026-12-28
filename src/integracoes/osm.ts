import { AGENTE } from '../ambiente.ts';
import { acharSegmento, nomeDaCategoria } from './segmentos.ts';
import { ErroUsuario, pedirJson, type Achado, type Ponto } from './tipos.ts';

const CAB = { 'User-Agent': AGENTE, 'Accept-Language': 'pt-BR' };
const cache = new Map<string, Ponto>();

// O Nominatim aceita no máximo uma consulta por segundo.
let fila: Promise<unknown> = Promise.resolve();
function naVez<T>(tarefa: () => Promise<T>): Promise<T> {
  const r = fila.then(tarefa);
  fila = r.catch(() => {}).then(() => new Promise((ok) => setTimeout(ok, 1100)));
  return r;
}

/** O ponto que o mapa dá para um município é o meio do território; a sede costuma estar longe dele. */
async function centroDaCidade(relacao: number): Promise<{ lat: number; lng: number } | null> {
  try {
    const r = await pedirJson<{ elements: { lat: number; lon: number }[] }>('https://overpass-api.de/api/interpreter', {
      method: 'POST', headers: { ...CAB, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: `[out:json][timeout:8];rel(${Number(relacao)});node(r)["place"];out 1;` }),
    }, 'O OpenStreetMap', 9000);
    return r.elements[0] ? { lat: r.elements[0].lat, lng: r.elements[0].lon } : null;
  } catch { return null; }
}

export async function localizar(local: string): Promise<Ponto> {
  const chave = local.trim().toLowerCase();
  const pronto = cache.get(chave);
  if (pronto) return pronto;
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: local, format: 'jsonv2', limit: '1', countrycodes: 'br', addressdetails: '1' })}`;
  const [r] = await naVez(() => pedirJson<{ lat: string; lon: string; display_name: string; osm_type: string; osm_id: number; category: string; addresstype?: string; address?: Record<string, string> }[]>(url, { headers: CAB }, 'O OpenStreetMap'));
  if (!r) throw new ErroUsuario(`Não achei "${local}" no mapa. Tente cidade e estado, como "Campinas, SP".`);
  const a = r.address ?? {};
  const sede = r.osm_type === 'relation' && r.category === 'boundary' ? await centroDaCidade(r.osm_id) : null;
  const ponto = { ...(sede ?? { lat: Number(r.lat), lng: Number(r.lon) }), nome: r.display_name.split(',').slice(0, 2).join(','),
    cidade: a.city ?? a.town ?? a.municipality ?? a.village ?? null, uf: a.state ? UFS[a.state] ?? null : null, bairro: ['suburb', 'neighbourhood', 'quarter'].includes(r.addresstype ?? '') ? a[r.addresstype!] ?? null : null };
  cache.set(chave, ponto);
  return ponto;
}

const UFS: Record<string, string> = { Acre: 'AC', Alagoas: 'AL', Amapá: 'AP', Amazonas: 'AM', Bahia: 'BA', Ceará: 'CE', 'Distrito Federal': 'DF', 'Espírito Santo': 'ES', Goiás: 'GO', Maranhão: 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', Pará: 'PA', Paraíba: 'PB', Paraná: 'PR', Pernambuco: 'PE', Piauí: 'PI', 'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS', Rondônia: 'RO', Roraima: 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', Sergipe: 'SE', Tocantins: 'TO' };

/** Descobre rua, bairro e cidade a partir do ponto no mapa. */
export async function enderecoDoPonto(lat: number, lng: number) {
  const url = `https://nominatim.openstreetmap.org/reverse?${new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '18' })}`;
  const { address: a = {} } = await naVez(() => pedirJson<{ address?: Record<string, string> }>(url, { headers: CAB }, 'O OpenStreetMap'));
  return {
    endereco: a.road ? [a.road, a.house_number].filter(Boolean).join(', ') : null,
    bairro: a.suburb ?? a.neighbourhood ?? null, cidade: a.city ?? a.town ?? a.village ?? a.municipality ?? null,
    uf: a.state ? UFS[a.state] ?? null : null, cep: a.postcode ?? null,
  };
}

const VOGAIS: Record<string, string> = { a: '[aáàâã]', e: '[eéê]', i: '[ií]', o: '[oóôõ]', u: '[uúü]', c: '[cç]' };
/** Só letras, números e espaços chegam à consulta, então o texto digitado não consegue alterá-la. */
function regexNome(termo: string): string {
  return termo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim().replace(/ +/g, ' ')
    .replace(/[aeiouc]/g, (l) => VOGAIS[l]!);
}

interface Elemento { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
export async function buscarOsm(termo: string, centro: Ponto, raio: number): Promise<Achado[]> {
  const achado = acharSegmento(termo);
  const area = `(around:${Math.round(raio)},${centro.lat},${centro.lng})`;
  const nome = achado ? achado.nome : termo;
  const filtroNome = nome ? `["name"~"${regexNome(nome)}",i]` : '["name"]';
  if (nome && regexNome(nome).length < 3) throw new ErroUsuario('Escreva um segmento ou nome com pelo menos três letras.');
  const linhas = achado
    ? achado.segmento.tags.map(([k, v]) => `nwr["${k}"="${v}"]${filtroNome}${area};`)
    : ['shop', 'office', 'amenity', 'craft', 'healthcare', 'leisure', 'tourism'].map((k) => `nwr["${k}"]${filtroNome}${area};`);
  const consulta = `[out:json][timeout:25];(${linhas.join('')});out center tags 200;`;
  let erro: unknown;
  for (const servidor of ['overpass-api.de', 'overpass.private.coffee', 'overpass-api.de']) {
    try {
      const r = await pedirJson<{ elements: Elemento[]; remark?: string }>(`https://${servidor}/api/interpreter`, {
        method: 'POST', headers: { ...CAB, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: consulta }),
      }, 'O OpenStreetMap', 30000);
      if (r.remark?.includes('error') && !r.elements.length) throw new ErroUsuario('O OpenStreetMap está sobrecarregado agora. Tente um raio menor ou espere um minuto.');
      return r.elements.flatMap((e) => converter(e, achado?.segmento.nome ?? null));
    } catch (e) { erro = e; }
  }
  throw erro;
}

function converter(e: Elemento, segmento: string | null): Achado[] {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
  if (!t.name || lat === undefined || lng === undefined) return [];
  const rede = (k: string) => t[`contact:${k}`] ?? t[k] ?? null;
  return [{
    origem: 'osm', origem_id: `${e.type}/${e.id}`, nome: t.name, categoria: segmento ?? nomeDaCategoria(t),
    telefone: rede('phone') ?? rede('mobile'), whatsapp: rede('whatsapp'), email: rede('email'), site: rede('website'),
    instagram: rede('instagram'), facebook: rede('facebook'),
    endereco: t['addr:street'] ? [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ') : null,
    bairro: t['addr:suburb'] ?? null, cidade: t['addr:city'] ?? null, uf: t['addr:state']?.length === 2 ? t['addr:state'] : null, cep: t['addr:postcode'] ?? null,
    lat, lng, nota: null, avaliacoes: null, link_mapa: `https://www.openstreetmap.org/${e.type}/${e.id}`,
  }];
}
