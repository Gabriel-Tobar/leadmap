import { pedirJson, type Achado, type Ponto } from './tipos.ts';

const VAZIO = { categoria: null, telefone: null, email: null, site: null, instagram: null, endereco: null, bairro: null, cidade: null, uf: null, cep: null, nota: null, avaliacoes: null, link_mapa: null };
/** Muita empresa cadastra o Instagram no lugar do site. */
const separar = (url?: string | null) => /instagram\.com/i.test(url ?? '') ? { site: null, instagram: url! } : { site: url ?? null, instagram: null };
const ufDe = (s?: string) => (s?.length === 2 ? s.toUpperCase() : null);

export async function buscarSerp(chave: string, termo: string, centro: Ponto, raio: number, paginas = 3): Promise<Achado[]> {
  interface R { local_results?: { place_id: string; title: string; phone?: string; website?: string; rating?: number; reviews?: number; address?: string; type?: string; gps_coordinates?: { latitude: number; longitude: number } }[] }
  const zoom = Math.max(10, Math.min(16, Math.round(15.5 - Math.log2(raio / 1000)))), achados: Achado[] = [];
  for (let i = 0; i < paginas; i++) {
    const q = new URLSearchParams({ engine: 'google_maps', type: 'search', q: termo, ll: `@${centro.lat},${centro.lng},${zoom}z`, hl: 'pt-br', start: String(i * 20), api_key: chave });
    let r: R;
    try { r = await pedirJson<R>(`https://serpapi.com/search.json?${q}`, {}, 'A SerpApi', 30000); } catch (e) { if (achados.length) break; throw e; }
    for (const l of r.local_results ?? []) achados.push({ ...VAZIO, origem: 'serpapi', origem_id: l.place_id, nome: l.title, categoria: l.type ?? null, telefone: l.phone ?? null, ...separar(l.website), endereco: l.address ?? null, lat: l.gps_coordinates?.latitude ?? null, lng: l.gps_coordinates?.longitude ?? null, nota: l.rating ?? null, avaliacoes: l.reviews ?? null, link_mapa: `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(l.place_id)}` });
    if ((r.local_results?.length ?? 0) < 20) break;
  }
  return achados;
}

/** Procura o perfil do Instagram pelo nome da empresa. Gasta uma consulta da SerpApi. */
export async function acharInstagram(chave: string, nome: string, cidade: string): Promise<string | null> {
  const r = await pedirJson<{ organic_results?: { link: string }[] }>(`https://serpapi.com/search.json?${new URLSearchParams({ engine: 'google', q: `site:instagram.com ${nome} ${cidade}`, hl: 'pt-br', gl: 'br', api_key: chave })}`, {}, 'A SerpApi', 30000);
  for (const { link } of r.organic_results ?? []) {
    const u = /instagram\.com\/([a-z0-9._]{2,30})\/?(?:\?|$)/i.exec(link)?.[1];
    if (u && !['p', 'reel', 'explore', 'popular'].includes(u)) return `https://www.instagram.com/${u}`;
  }
  return null;
}

export async function buscarHere(chave: string, termo: string, centro: Ponto, raio: number, limite = 100): Promise<Achado[]> {
  type V = { value: string }[];
  interface R { items?: { id: string; title: string; resultType?: string; position?: { lat: number; lng: number }; address?: { street?: string; houseNumber?: string; district?: string; city?: string; stateCode?: string; postalCode?: string }; contacts?: { phone?: V; mobile?: V; www?: V; email?: V }[]; categories?: { name: string }[] }[] }
  const q = new URLSearchParams({ q: termo, in: `circle:${centro.lat},${centro.lng};r=${Math.round(raio)}`, limit: String(limite), lang: 'pt-BR', apiKey: chave });
  const r = await pedirJson<R>(`https://discover.search.hereapi.com/v1/discover?${q}`, {}, 'O HERE');
  return (r.items ?? []).filter((l) => l.position && (!l.resultType || l.resultType === 'place')).map((l) => {
    const c = l.contacts ?? [], v = (k: 'phone' | 'mobile' | 'www' | 'email') => c.flatMap((x) => x[k] ?? []).map((x) => x.value);
    const tels = [...v('phone'), ...v('mobile')];
    return { ...VAZIO, origem: 'here', origem_id: l.id, nome: l.title, categoria: l.categories?.[0]?.name ?? null, telefone: tels[0] ?? null, telefone2: tels[1] ?? null, email: v('email')[0] ?? null, ...separar(v('www')[0]),
      endereco: [l.address?.street, l.address?.houseNumber].filter(Boolean).join(', ') || null, bairro: l.address?.district ?? null, cidade: l.address?.city ?? null, uf: ufDe(l.address?.stateCode), cep: l.address?.postalCode ?? null, lat: l.position!.lat, lng: l.position!.lng };
  });
}

export async function buscarTomtom(chave: string, termo: string, centro: Ponto, raio: number, limite = 100): Promise<Achado[]> {
  interface R { results?: { id: string; poi?: { name: string; phone?: string; url?: string; categories?: string[] }; address?: { streetName?: string; streetNumber?: string; municipalitySubdivision?: string; municipality?: string; countrySubdivisionCode?: string; postalCode?: string }; position?: { lat: number; lon: number } }[] }
  const q = new URLSearchParams({ key: chave, lat: String(centro.lat), lon: String(centro.lng), radius: String(Math.round(raio)), limit: String(limite), countrySet: 'BR', language: 'pt-BR' });
  const r = await pedirJson<R>(`https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(termo)}.json?${q}`, {}, 'O TomTom');
  return (r.results ?? []).filter((l) => l.poi && l.position).map((l) => ({ ...VAZIO, origem: 'tomtom', origem_id: l.id, nome: l.poi!.name, categoria: l.poi!.categories?.[0] ?? null, telefone: l.poi!.phone ?? null, ...separar(l.poi!.url),
    endereco: [l.address?.streetName, l.address?.streetNumber].filter(Boolean).join(', ') || null, bairro: l.address?.municipalitySubdivision ?? null, cidade: l.address?.municipality ?? null, uf: ufDe(l.address?.countrySubdivisionCode), cep: l.address?.postalCode ?? null, lat: l.position!.lat, lng: l.position!.lon }));
}
