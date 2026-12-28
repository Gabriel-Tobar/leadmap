import { ErroUsuario, pedirJson, type Achado, type Ponto } from './tipos.ts';

interface Lugar {
  id: string; displayName?: { text: string }; primaryTypeDisplayName?: { text: string }; location?: { latitude: number; longitude: number };
  nationalPhoneNumber?: string; websiteUri?: string; rating?: number; userRatingCount?: number; googleMapsUri?: string; businessStatus?: string;
  addressComponents?: { longText: string; shortText: string; types: string[] }[];
}
const CAMPOS = ['id', 'displayName', 'primaryTypeDisplayName', 'addressComponents', 'location', 'nationalPhoneNumber', 'websiteUri', 'rating', 'userRatingCount', 'googleMapsUri', 'businessStatus'];

/** Google Places API (New), Text Search. Cada página traz até 20 lugares e conta como uma consulta. */
export async function buscarGoogle(chave: string, termo: string, centro: Ponto, raio: number, paginas = 3): Promise<Achado[]> {
  const achados: Achado[] = [];
  let pagina: string | undefined;
  // O retângulo restringe de verdade; o círculo da API só dá preferência.
  const dLat = raio / 111320, dLng = raio / (111320 * Math.cos((centro.lat * Math.PI) / 180));
  for (let i = 0; i < paginas; i++) {
    const r = await pedirJson<{ places?: Lugar[]; nextPageToken?: string }>('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': chave, 'X-Goog-FieldMask': [...CAMPOS.map((c) => `places.${c}`), 'nextPageToken'].join(',') },
      body: JSON.stringify({
        textQuery: termo, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20,
        locationRestriction: { rectangle: { low: { latitude: centro.lat - dLat, longitude: centro.lng - dLng }, high: { latitude: centro.lat + dLat, longitude: centro.lng + dLng } } },
        ...(pagina ? { pageToken: pagina } : {}),
      }),
    }, 'O Google Maps').catch((e: ErroUsuario) => { if (achados.length) return { places: [], nextPageToken: undefined }; throw e; });
    for (const l of r.places ?? []) {
      if (!l.location || !l.displayName || l.businessStatus === 'CLOSED_PERMANENTLY') continue;
      const parte = (tipo: string, curto = false) => { const c = l.addressComponents?.find((x) => x.types.includes(tipo)); return c ? (curto ? c.shortText : c.longText) : null; };
      const insta = /instagram\.com/i.test(l.websiteUri ?? '');
      achados.push({
        origem: 'google', origem_id: l.id, nome: l.displayName.text, categoria: l.primaryTypeDisplayName?.text ?? null,
        telefone: l.nationalPhoneNumber ?? null, email: null, site: insta ? null : l.websiteUri ?? null, instagram: insta ? l.websiteUri! : null,
        endereco: [parte('route'), parte('street_number')].filter(Boolean).join(', ') || null, bairro: parte('sublocality_level_1') ?? parte('sublocality'),
        cidade: parte('administrative_area_level_2') ?? parte('locality'), uf: parte('administrative_area_level_1', true), cep: parte('postal_code'),
        lat: l.location.latitude, lng: l.location.longitude, nota: l.rating ?? null, avaliacoes: l.userRatingCount ?? null, link_mapa: l.googleMapsUri ?? null,
      });
    }
    pagina = r.nextPageToken;
    if (!pagina) break;
  }
  return achados;
}
