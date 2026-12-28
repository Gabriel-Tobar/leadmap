import { tarefasAbertas, tarefasFeitas, type Tarefa } from '../dados/tarefas.ts';
import { localIso } from '../servicos/formatos.ts';
import { html } from './html.ts';
import { nomePagina, pagina, vazio } from './layout.ts';
import { formTarefa, linhaTarefa } from './pecas.ts';

export async function telaTarefas(): Promise<string> {
  const [abertas, feitas] = await Promise.all([tarefasAbertas(), tarefasFeitas()]);
  const hoje = localIso().slice(0, 10), agora = localIso();
  const limite = localIso(new Date(Date.now() + 7 * 86400000)).slice(0, 10);
  const venceu = (t: Tarefa) => !!t.vence_em && (t.vence_em.length > 10 ? t.vence_em < agora : t.vence_em < hoje);
  const dia = (t: Tarefa) => t.vence_em?.slice(0, 10) ?? '';
  const grupos: [string, Tarefa[]][] = [
    ['Atrasadas', abertas.filter(venceu)], ['Hoje', abertas.filter((t) => !venceu(t) && dia(t) === hoje)],
    ['Próximos 7 dias', abertas.filter((t) => dia(t) > hoje && dia(t) <= limite)], ['Mais para frente', abertas.filter((t) => dia(t) > limite)], ['Sem data', abertas.filter((t) => !t.vence_em)],
  ];
  const corpo = html`<div class="estreita"><section class="cartela">${formTarefa()}</section>
  ${abertas.length ? grupos.filter(([, t]) => t.length).map(([n, t]) => html`<section class="cartela"><header><h2>${n}</h2><span class="quieto">${t.length}</span></header><ul class="lista tarefas">${t.map((x) => linhaTarefa(x))}</ul></section>`) : vazio('Nada pendente', 'Crie uma tarefa aqui ou marque um retorno na ficha de um lead.')}
  ${feitas.length ? html`<details class="cartela"><summary>Concluídas (${feitas.length})</summary><ul class="lista tarefas">${feitas.map((x) => linhaTarefa(x))}</ul></details>` : ''}</div>`;
  return pagina({ id: 'tarefas', titulo: nomePagina('tarefas'), corpo });
}
