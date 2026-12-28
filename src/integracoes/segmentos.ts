import { semAcento } from '../servicos/formatos.ts';

export interface Segmento { nome: string; tags: [string, string][]; outros?: string[]; /** Atividades econômicas (CNAE) na Receita Federal. */ cnae: string[] }
/** Cada segmento em português e as marcações correspondentes no OpenStreetMap. */
export const SEGMENTOS: Segmento[] = [
  { nome: 'Academia', cnae: ['9313100'], tags: [['leisure', 'fitness_centre']], outros: ['academias', 'crossfit'] },
  { nome: 'Advocacia', cnae: ['6911701'], tags: [['office', 'lawyer']], outros: ['advogado', 'advogados', 'escritorio de advocacia'] },
  { nome: 'Agência de marketing', cnae: ['7311400', '7319003', '7319004'], tags: [['office', 'advertising_agency']], outros: ['agencia de publicidade', 'marketing', 'publicidade'] },
  { nome: 'Agência de viagens', cnae: ['7911200'], tags: [['shop', 'travel_agency']], outros: ['turismo'] },
  { nome: 'Arquitetura', cnae: ['7111100'], tags: [['office', 'architect']], outros: ['arquiteto', 'arquitetos'] },
  { nome: 'Autoescola', cnae: ['8599601'], tags: [['amenity', 'driving_school']], outros: ['autoescolas'] },
  { nome: 'Bar', cnae: ['5611204', '5611205'], tags: [['amenity', 'bar'], ['amenity', 'pub']], outros: ['bares'] },
  { nome: 'Barbearia', cnae: ['9602501'], tags: [['shop', 'hairdresser'], ['shop', 'barber']], outros: ['barbearias', 'barbeiro'] },
  { nome: 'Cafeteria', cnae: ['5611203'], tags: [['amenity', 'cafe']], outros: ['cafe', 'cafes', 'cafeterias'] },
  { nome: 'Clínica médica', cnae: ['8630501', '8630502', '8630503'], tags: [['amenity', 'clinic'], ['amenity', 'doctors']], outros: ['clinica', 'clinicas', 'medico', 'medicos'] },
  { nome: 'Clínica veterinária', cnae: ['7500100'], tags: [['amenity', 'veterinary']], outros: ['veterinario', 'veterinaria', 'veterinarias'] },
  { nome: 'Concessionária', cnae: ['4511101', '4511102'], tags: [['shop', 'car']], outros: ['concessionarias', 'loja de carros'] },
  { nome: 'Contabilidade', cnae: ['6920601'], tags: [['office', 'accountant'], ['office', 'tax_advisor']], outros: ['contador', 'contadores'] },
  { nome: 'Dentista', cnae: ['8630504'], tags: [['amenity', 'dentist'], ['healthcare', 'dentist']], outros: ['dentistas', 'odontologia', 'clinica odontologica'] },
  { nome: 'Escola', cnae: ['8512100', '8513900', '8520100'], tags: [['amenity', 'school'], ['amenity', 'kindergarten']], outros: ['escolas', 'colegio', 'colegios'] },
  { nome: 'Escola de idiomas', cnae: ['8593700'], tags: [['amenity', 'language_school']], outros: ['idiomas', 'ingles'] },
  { nome: 'Estética e beleza', cnae: ['9602502'], tags: [['shop', 'beauty'], ['shop', 'cosmetics']], outros: ['estetica', 'clinica de estetica', 'esteticista'] },
  { nome: 'Farmácia', cnae: ['4771701'], tags: [['amenity', 'pharmacy']], outros: ['farmacias', 'drogaria'] },
  { nome: 'Fisioterapia', cnae: ['8650004'], tags: [['healthcare', 'physiotherapist']], outros: ['fisioterapeuta'] },
  { nome: 'Floricultura', cnae: ['4789002'], tags: [['shop', 'florist']], outros: ['floriculturas', 'flores'] },
  { nome: 'Hotel e pousada', cnae: ['5510801', '5590699'], tags: [['tourism', 'hotel'], ['tourism', 'guest_house'], ['tourism', 'hostel']], outros: ['hotel', 'hoteis', 'pousada', 'pousadas'] },
  { nome: 'Imobiliária', cnae: ['6821801'], tags: [['office', 'estate_agent']], outros: ['imobiliarias', 'corretor de imoveis'] },
  { nome: 'Joalheria', cnae: ['4783101'], tags: [['shop', 'jewelry']], outros: ['joalherias', 'joias'] },
  { nome: 'Lanchonete', cnae: ['5611203'], tags: [['amenity', 'fast_food']], outros: ['lanchonetes', 'hamburgueria', 'fast food'] },
  { nome: 'Lavanderia', cnae: ['9601701'], tags: [['shop', 'laundry'], ['shop', 'dry_cleaning']], outros: ['lavanderias'] },
  { nome: 'Loja de roupas', cnae: ['4781400'], tags: [['shop', 'clothes'], ['shop', 'boutique']], outros: ['roupas', 'boutique', 'moda'] },
  { nome: 'Material de construção', cnae: ['4744001', '4744005', '4744099'], tags: [['shop', 'doityourself'], ['shop', 'hardware'], ['shop', 'trade']], outros: ['construcao', 'ferragens'] },
  { nome: 'Mercado', cnae: ['4711302', '4712100'], tags: [['shop', 'supermarket'], ['shop', 'convenience']], outros: ['mercados', 'supermercado', 'supermercados', 'mercearia'] },
  { nome: 'Móveis e decoração', cnae: ['4754701'], tags: [['shop', 'furniture'], ['shop', 'interior_decoration']], outros: ['moveis', 'decoracao'] },
  { nome: 'Oficina mecânica', cnae: ['4520001'], tags: [['shop', 'car_repair'], ['shop', 'motorcycle_repair']], outros: ['oficina', 'oficinas', 'mecanica', 'mecanico'] },
  { nome: 'Ótica', cnae: ['4774100'], tags: [['shop', 'optician']], outros: ['oticas', 'oculos'] },
  { nome: 'Padaria', cnae: ['4721102', '1091102'], tags: [['shop', 'bakery']], outros: ['padarias', 'panificadora'] },
  { nome: 'Papelaria', cnae: ['4761003'], tags: [['shop', 'stationery']], outros: ['papelarias'] },
  { nome: 'Pet shop', cnae: ['4789004', '9609208'], tags: [['shop', 'pet'], ['shop', 'pet_grooming']], outros: ['petshop', 'pet shops', 'pets'] },
  { nome: 'Psicologia', cnae: ['8650003'], tags: [['healthcare', 'psychotherapist']], outros: ['psicologo', 'psicologa', 'psicologos'] },
  { nome: 'Restaurante', cnae: ['5611201'], tags: [['amenity', 'restaurant']], outros: ['restaurantes', 'pizzaria', 'churrascaria'] },
  { nome: 'Salão de beleza', cnae: ['9602501'], tags: [['shop', 'hairdresser'], ['shop', 'beauty']], outros: ['salao', 'saloes', 'cabeleireiro'] },
  { nome: 'Seguros', cnae: ['6622300'], tags: [['office', 'insurance']], outros: ['seguradora', 'corretora de seguros'] },
  { nome: 'Sorveteria', cnae: ['1053800'], tags: [['amenity', 'ice_cream'], ['shop', 'ice_cream']], outros: ['sorveterias', 'acaiteria'] },
  { nome: 'Tatuagem', cnae: ['9609206'], tags: [['shop', 'tattoo']], outros: ['tatuador', 'estudio de tatuagem'] },
  { nome: 'Tecnologia', cnae: ['6201501', '6202300', '9511800'], tags: [['office', 'it'], ['shop', 'computer']], outros: ['software', 'informatica', 'ti'] },
];
// Termos que são uma parte de um segmento maior: aqui o nome do lugar também precisa bater.
const ESPECIFICOS = new Set(['pizzaria', 'churrascaria', 'hamburgueria', 'crossfit', 'barbearia', 'barbearias', 'barbeiro', 'acaiteria', 'ingles']);

export function acharSegmento(termo: string): { segmento: Segmento; nome: string | null } | null {
  const t = semAcento(termo);
  const segmento = SEGMENTOS.find((s) => semAcento(s.nome) === t || s.outros?.includes(t));
  return segmento ? { segmento, nome: ESPECIFICOS.has(t) ? t.replace(/s$/, '') : null } : null;
}
export function nomeDaCategoria(tags: Record<string, string>): string | null {
  return SEGMENTOS.find((s) => s.tags.some(([k, v]) => tags[k] === v))?.nome ?? null;
}
