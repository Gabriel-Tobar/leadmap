import { createHmac } from 'node:crypto';
import { config } from '../dados/config.ts';
import { depoisDaResposta } from '../servicos/depois.ts';
import type { Lead } from '../dados/leads.ts';

/** Avisa o endereço configurado (n8n, Make, Zapier, sistema próprio). Uma falha aqui nunca atrapalha o CRM. */
export async function enviarWebhook(evento: string, dados: unknown): Promise<void> {
  const { webhook_url: url, webhook_segredo: segredo } = config().integracoes;
  if (!url) return;
  const corpo = JSON.stringify({ evento, enviado_em: new Date().toISOString(), dados });
  const cabecalhos: Record<string, string> = { 'Content-Type': 'application/json' };
  if (segredo) cabecalhos['X-LeadMap-Assinatura'] = createHmac('sha256', segredo).update(corpo).digest('hex');
  const r = await fetch(url, { method: 'POST', headers: cabecalhos, body: corpo, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`O endereço respondeu com erro ${r.status}.`);
}
/** Um aviso por lead, um de cada vez, depois que a resposta já foi para a tela. */
export function avisarWebhook(evento: string, leads: Lead[]): void {
  const reais = leads.filter((l) => l.origem !== 'exemplo');
  if (!config().integracoes.webhook_url || !reais.length) return;
  depoisDaResposta(async () => { for (const l of reais) await enviarWebhook(evento, l).catch((e: Error) => console.warn(`Webhook ${evento}: ${e.message}`)); });
}
