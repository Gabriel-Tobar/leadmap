import { pedirJson, type Achado, type Ponto } from './tipos.ts';

interface Lugar {
  fsq_place_id: string; name: string; latitude?: number; longitude?: number; tel?: string; email?: string; website?: string; date_closed?: string;
  categories?: { name: string }[]; social_media?: { instagram?: string; facebook_id?: string };
  location?: { address?: string; locality?: string; region?: string; postcode?: string };
}
export async function buscarFoursquare(chave: string, termo: string, centro: Ponto, raio: number, limite = 50): Promise<Achado[]> {
  const q = new URLSearchParams({ query: termo, ll: `${centro.lat},${centro.lng}`, radius: String(Math.round(raio)), limit: String(limite) });
  const r = await pedirJson<{ results?: Lugar[] }>(`https://places-api.foursquare.com/places/search?${q}`, {
    headers: { Authorization: `Bearer ${chave}`, 'X-Places-Api-Version': '2025-06-17', Accept: 'application/json', 'Accept-Language': 'pt' },
  }, 'O Foursquare');
  return (r.results ?? []).filter((l) => l.latitude != null && l.longitude != null && !l.date_closed).map((l) => ({
    origem: 'foursquare', origem_id: l.fsq_place_id, nome: l.name, categoria: l.categories?.[0]?.name ?? null,
    telefone: l.tel ?? null, email: l.email ?? null, site: l.website ?? null, instagram: l.social_media?.instagram ?? null,
    endereco: l.location?.address ?? null, bairro: null, cidade: l.location?.locality ?? null, uf: l.location?.region ?? null, cep: l.location?.postcode ?? null,
    lat: l.latitude!, lng: l.longitude!, nota: null, avaliacoes: null, link_mapa: null,
  }));
}
