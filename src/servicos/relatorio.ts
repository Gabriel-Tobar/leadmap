import { todos } from '../dados/banco.ts';
import { noFunil, type Lead } from '../dados/leads.ts';
import { numero, reais } from './formatos.ts';

export interface Periodo { de: Date; ate: Date; nome: string }
export interface Medidas { encontrados: number; crm: number; contatos: number; buscas: number; tarefas: number; ganhos: number; perdidos: number; valor: number; aproveitamento: number | null }
export interface Item { chave: keyof Medidas; nome: string; atual: string; antes: string; variacao: number | null; direcao: 'subiu' | 'caiu' | 'igual' | 'novo'; bom: boolean; explica: string }

const DIA = 86400000;
export const inicioDoDia = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somarDias = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Período anterior com o mesmo número de dias, terminando onde este começa. */
export function anterior(p: Periodo): Periodo {
  const dias = Math.max(1, Math.round((p.ate.getTime() - p.de.getTime()) / DIA));
  return { de: somarDias(p.de, -dias), ate: p.de, nome: 'período anterior' };
}
/** Os últimos dias, contando hoje inteiro. */
export function ultimosDias(n: number): Periodo { const amanha = somarDias(new Date(), 1); return { de: somarDias(amanha, -n), ate: amanha, nome: `Últimos ${n} dias` }; }

export interface Eventos { contatos: string[]; buscas: string[]; tarefas: string[] }
/** Datas de tudo o que foi feito, lidas uma vez e usadas em todos os períodos. */
export async function carregarEventos(): Promise<Eventos> {
  const [a, t] = await Promise.all([todos<{ tipo: string; d: string }>("SELECT tipo, criado_em AS d FROM atividades WHERE tipo IN ('contato','busca')"), todos<{ d: string }>('SELECT concluida_em AS d FROM tarefas WHERE concluida_em IS NOT NULL')]);
  const de = (tipo: string) => a.filter((x) => x.tipo === tipo).map((x) => x.d);
  return { contatos: de('contato'), buscas: de('busca'), tarefas: t.map((x) => x.d) };
}
export function medir(leads: Lead[], e: Eventos, p: Periodo): Medidas {
  const dentro = (iso: string | null) => !!iso && Date.parse(iso) >= p.de.getTime() && Date.parse(iso) < p.ate.getTime();
  const fechados = noFunil(leads).filter((l) => dentro(l.fechado_em));
  const ganhos = fechados.filter((l) => l.coluna.tipo === 'ganho'), perdidos = fechados.filter((l) => l.coluna.tipo === 'perdido').length;
  return {
    encontrados: leads.filter((l) => dentro(l.criado_em)).length, crm: noFunil(leads).filter((l) => dentro(l.crm_em)).length,
    contatos: e.contatos.filter(dentro).length,
    buscas: e.buscas.filter(dentro).length,
    tarefas: e.tarefas.filter(dentro).length,
    ganhos: ganhos.length, perdidos, valor: ganhos.reduce((s, l) => s + l.valor, 0),
    aproveitamento: fechados.length ? Math.round((ganhos.length / fechados.length) * 100) : null,
  };
}

const NOMES: { chave: keyof Medidas; nome: string; formato?: (n: number) => string; menorMelhor?: boolean; explica: string; dica: string }[] = [
  { chave: 'encontrados', nome: 'Leads encontrados', explica: 'Empresas que as suas buscas e cadastros trouxeram.', dica: 'Faça buscas em outros nichos e cidades.' },
  { chave: 'crm', nome: 'Entraram no CRM', explica: 'Leads que receberam uma etiqueta e foram para o quadro.', dica: 'Etiquete os melhores leads da lista para começar a trabalhar neles.' },
  { chave: 'contatos', nome: 'Contatos feitos', explica: 'Vezes que você abriu o WhatsApp, o e-mail ou a ligação pelo sistema.', dica: 'Reserve um horário fixo do dia para chamar os leads.' },
  { chave: 'ganhos', nome: 'Vendas ganhas', explica: 'Leads que chegaram a uma coluna do tipo venda ganha.', dica: 'Retome quem está parado em proposta.' },
  { chave: 'valor', nome: 'Valor vendido', formato: reais, explica: 'Soma do valor dos leads ganhos. Depende do campo Valor preenchido.', dica: 'Confira se os leads ganhos estão com o valor preenchido.' },
  { chave: 'aproveitamento', nome: 'Aproveitamento', formato: (n) => `${n}%`, explica: 'De cada 100 negociações encerradas, quantas viraram venda.', dica: 'Veja nos leads perdidos em que etapa eles desistiram.' },
  { chave: 'perdidos', nome: 'Vendas perdidas', menorMelhor: true, explica: 'Leads que foram para uma coluna do tipo venda perdida.', dica: 'Anote o motivo de cada perda na ficha.' },
  { chave: 'tarefas', nome: 'Tarefas concluídas', explica: 'Tarefas marcadas como feitas.', dica: 'Crie uma tarefa de retorno logo depois de cada contato.' },
  { chave: 'buscas', nome: 'Buscas feitas', explica: 'Quantas vezes você procurou empresas.', dica: 'Busque ao menos um nicho novo por semana.' },
];

export function comparar(a: Medidas, b: Medidas): Item[] {
  return NOMES.map(({ chave, nome, formato = numero, menorMelhor, explica }) => {
    const x = a[chave], y = b[chave], f = (v: number | null) => (v === null ? 'Sem dados' : formato(v));
    const d = (x ?? 0) - (y ?? 0);
    const direcao = x === null || y === null ? 'igual' : d === 0 ? 'igual' : y === 0 ? 'novo' : d > 0 ? 'subiu' : 'caiu';
    return { chave, nome, atual: f(x), antes: f(y), direcao, variacao: x === null || !y ? null : chave === 'aproveitamento' ? d : Math.round((d / y) * 100), bom: menorMelhor ? d <= 0 : d >= 0, explica };
  });
}

export interface Avaliacao { estado: 'melhor' | 'igual' | 'pior' | 'primeiro' | 'vazio'; titulo: string; texto: string; dicas: string[] }
const PESOS: Partial<Record<keyof Medidas, number>> = { valor: 3, ganhos: 3, contatos: 2, crm: 2, encontrados: 1, aproveitamento: 1, tarefas: 1 };
/** Resultado e contato pesam mais do que volume: encontrar muitos leads sem falar com eles não é avanço. */
export function avaliar(itens: Item[], a: Medidas, b: Medidas): Avaliacao {
  const soma = (m: Medidas) => m.encontrados + m.crm + m.contatos + m.ganhos + m.perdidos + m.tarefas + m.buscas;
  const caiu = itens.filter((i) => !i.bom), subiu = itens.filter((i) => i.bom && i.direcao !== 'igual');
  const dicas = caiu.map((i) => NOMES.find((n) => n.chave === i.chave)!.dica).slice(0, 3);
  if (!soma(a)) return { estado: 'vazio', titulo: 'Sem movimento neste período', texto: soma(b) ? 'No período anterior houve atividade e neste nada foi registrado.' : 'Nada foi registrado nas datas escolhidas.', dicas: [NOMES[0]!.dica] };
  if (!soma(b)) return { estado: 'primeiro', titulo: 'Este é o seu ponto de partida', texto: 'O período anterior não tem dados, então ainda não dá para dizer se melhorou. O próximo relatório já compara com este.', dicas: a.contatos ? [] : [NOMES[2]!.dica] };
  const nota = itens.reduce((s, i) => s + (i.direcao === 'igual' ? 0 : i.bom ? 1 : -1) * (PESOS[i.chave] ?? 0), 0);
  const lista = (x: Item[]) => x.slice(0, 3).map((i) => i.nome.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1');
  const texto = [subiu.length && `Melhorou em ${lista(subiu)}.`, caiu.length && `Piorou em ${lista(caiu)}.`].filter(Boolean).join(' ') || 'Os números são os mesmos do período anterior.';
  if (nota >= 2) return { estado: 'melhor', titulo: 'Melhor que o período anterior', texto, dicas };
  if (nota <= -2) return { estado: 'pior', titulo: 'Abaixo do período anterior', texto, dicas };
  return { estado: 'igual', titulo: 'No mesmo ritmo do período anterior', texto, dicas };
}
