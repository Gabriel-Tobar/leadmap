import { todos } from './banco.ts';
export interface Tarefa { id: number; lead_id: number | null; titulo: string; tipo: string; vence_em: string | null; concluida_em: string | null; criado_em: string; lead: string | null }
export const TIPOS_TAREFA: Record<string, string> = { tarefa: 'Tarefa', ligacao: 'Ligação', mensagem: 'Mensagem', reuniao: 'Reunião', proposta: 'Proposta' };
const BASE = `SELECT t.*, l.nome AS lead FROM tarefas t LEFT JOIN leads l ON l.id = t.lead_id WHERE (l.id IS NULL OR l.excluido_em IS NULL)`;
export const tarefasAbertas = (): Promise<Tarefa[]> => todos(`${BASE} AND t.concluida_em IS NULL ORDER BY t.vence_em IS NULL, t.vence_em, t.id`);
export const tarefasFeitas = (): Promise<Tarefa[]> => todos(`${BASE} AND t.concluida_em IS NOT NULL ORDER BY t.concluida_em DESC LIMIT 50`);
export const tarefasDoLead = (id: number): Promise<Tarefa[]> => todos(`${BASE} AND t.lead_id = ? ORDER BY t.concluida_em IS NOT NULL, t.vence_em IS NULL, t.vence_em`, id);
