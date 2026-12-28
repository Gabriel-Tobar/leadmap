import type { Config, Regra } from '../dados/config.ts';
import { semAcento } from './formatos.ts';

export interface Pontuavel {
  telefone?: string | null; whatsapp?: string | null; email?: string | null; site?: string | null; instagram?: string | null;
  nota?: number | null; avaliacoes?: number | null; categoria?: string | null; nome?: string; cidade?: string | null;
}
const lista = (s: string) => s.split(/[,;\n]/).map(semAcento).filter(Boolean);

/** Compara o lead com o "cliente ideal" das configurações. Regra sem dado para avaliar não conta contra o lead. */
export function pontuar(l: Pontuavel, n: Config['negocio']): { pontos: number; motivos: { regra: Regra; ok: boolean }[] } {
  const segmentos = lista(n.segmentos);
  const cidades = lista(n.cidades);
  const alvo = semAcento(`${l.categoria ?? ''} ${l.nome ?? ''}`);
  const testes: Record<Regra, boolean | null> = {
    telefone: !!(l.telefone || l.whatsapp), email: !!l.email, com_site: !!l.site, sem_site: !l.site, instagram: !!l.instagram,
    nota: l.nota == null ? null : l.nota >= n.nota_min,
    avaliacoes: l.avaliacoes == null ? null : l.avaliacoes >= n.avaliacoes_min,
    segmento: segmentos.length ? segmentos.some((s) => alvo.includes(s)) : null,
    cidade: cidades.length && l.cidade ? cidades.includes(semAcento(l.cidade)) : null,
  };
  let soma = 0, total = 0;
  const motivos: { regra: Regra; ok: boolean }[] = [];
  for (const [regra, ok] of Object.entries(testes) as [Regra, boolean | null][]) {
    const peso = n.pesos[regra] ?? 0;
    if (!peso || ok === null) continue;
    total += peso;
    if (ok) soma += peso;
    motivos.push({ regra, ok });
  }
  return { pontos: total ? Math.round((soma / total) * 100) : 0, motivos };
}
