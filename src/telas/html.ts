import { ICONES } from './icones.ts';

export class Html {
  readonly texto: string;
  constructor(texto: string) { this.texto = texto; }
  toString(): string { return this.texto; }
}
const TROCAS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => TROCAS[c]!);
function parte(v: unknown): string {
  if (v instanceof Html) return v.texto;
  if (Array.isArray(v)) return v.map(parte).join('');
  return v === null || v === undefined || v === false || v === true ? '' : escapar(String(v));
}
/** Todo valor inserido é escapado, a não ser que já seja Html. É a defesa contra dados maliciosos vindos das fontes. */
export function html(textos: TemplateStringsArray, ...valores: unknown[]): Html {
  return new Html(textos.reduce((s, t, i) => s + t + (i < valores.length ? parte(valores[i]) : ''), ''));
}

const cache = new Map<string, Html>();
export function icone(nome: string): Html {
  let h = cache.get(nome);
  if (!h) {
    if (!ICONES[nome]) throw new Error(`Falta o ícone ${nome}. Rode: npm run icones`);
    cache.set(nome, h = new Html(`<svg class="icone" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor">${ICONES[nome]}</svg>`));
  }
  return h;
}

/** Contorno ondulado de oito lóbulos: a forma do símbolo, repetida no mapa do funil e nas telas de espera. */
export function onda(raio: number, amplitude: number, cx = 0, cy = 0): string {
  const n = 96, p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = raio + amplitude * Math.cos(8 * a + Math.PI);
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${p.join('L')}Z`;
}
const FORA = onda(46.5, 3.2), DENTRO = onda(34.5, 2.7);
let contador = 0;
export function simbolo(classe = ''): Html {
  const id = `m${++contador}`;
  return new Html(`<svg class="simbolo ${classe}" viewBox="-50 -50 100 100" aria-hidden="true"><mask id="${id}"><rect x="-50" y="-50" width="100" height="100" fill="#fff"/><g transform="translate(2 -3.5)"><path class="simbolo-dentro" d="${DENTRO}" fill="#000"/></g></mask><g mask="url(#${id})"><path class="simbolo-fora" d="${FORA}" fill="currentColor"/></g></svg>`);
}
export const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-64 -64 128 128"><rect x="-64" y="-64" width="128" height="128" rx="28" fill="#6d35d8"/><path fill="#ffffff" fill-rule="evenodd" d="${FORA}${onda(34.5, 2.7, 2, -3.5)}"/></svg>`;
