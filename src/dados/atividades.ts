import { rodar, todos } from './banco.ts';

export interface Atividade { id: number; lead_id: number | null; tipo: string; texto: string; criado_em: string; lead: string | null }

export const registrar = (tipo: string, texto: string, leadId: number | null = null): Promise<number> =>
  rodar('INSERT INTO atividades (lead_id, tipo, texto, criado_em) VALUES (?,?,?,?)', leadId, tipo, texto, new Date().toISOString());
export async function registrarContato(leadId: number, canal: string): Promise<void> {
  const nomes: Record<string, string> = { whatsapp: 'Abriu conversa no WhatsApp', email: 'Abriu um e-mail', ligacao: 'Ligou' };
  if (await rodar('UPDATE leads SET ultimo_contato = ? WHERE id = ?', new Date().toISOString(), leadId)) await registrar('contato', nomes[canal] ?? 'Fez contato', leadId);
}
export const atividadesRecentes = (limite: number): Promise<Atividade[]> => todos(
  `SELECT a.*, l.nome AS lead FROM atividades a LEFT JOIN leads l ON l.id = a.lead_id
   WHERE l.id IS NULL OR l.excluido_em IS NULL ORDER BY a.id DESC LIMIT ?`, limite);
export const atividadesDoLead = (id: number): Promise<Atividade[]> => todos(
  'SELECT a.*, NULL AS lead FROM atividades a WHERE lead_id = ? ORDER BY id DESC LIMIT 200', id);
