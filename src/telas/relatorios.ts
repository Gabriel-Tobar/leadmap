import { listarColunas, listarLeads, noFunil, ORIGENS } from '../dados/leads.ts';
import { numero, reais } from '../servicos/formatos.ts';
import { anterior, avaliar, carregarEventos, comparar, inicioDoDia, medir, ultimosDias, type Periodo } from '../servicos/relatorio.ts';
import { html, icone, type Html } from './html.ts';
import { nomePagina, pagina } from './layout.ts';
import { barras, colunasPorDia, variacao } from './pecas.ts';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const extenso = (d: Date) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const mais = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const faixa = (p: Periodo) => `${extenso(p.de)} a ${extenso(mais(p.ate, -1))}`;

export async function telaRelatorios(q: { dias?: string; de?: string; ate?: string }): Promise<string> {
  const data = (s?: string) => { const d = /^\d{4}-\d\d-\d\d$/.test(s ?? '') ? new Date(`${s}T00:00`) : null; return d && !Number.isNaN(d.getTime()) ? inicioDoDia(d) : null; };
  const de = data(q.de), ate = data(q.ate);
  const dias = [7, 30, 90, 365].includes(Number(q.dias)) ? Number(q.dias) : 30;
  const escolhido = !!de && !!ate && ate >= de;
  const p: Periodo = escolhido ? { de, ate: mais(ate, 1), nome: 'Datas escolhidas' } : ultimosDias(dias);
  const antes = anterior(p);
  const [leads, colunas, eventos] = await Promise.all([listarLeads(), listarColunas(), carregarEventos()]);
  const a = medir(leads, eventos, p), b = medir(leads, eventos, antes), itens = comparar(a, b), v = avaliar(itens, a, b);
  const doPeriodo = leads.filter((l) => Date.parse(l.criado_em) >= p.de.getTime() && Date.parse(l.criado_em) < p.ate.getTime());
  const crm = noFunil(leads);
  const total = Math.round((p.ate.getTime() - p.de.getTime()) / 86400000);
  const agrupar = (f: (l: (typeof leads)[number]) => string | null) => { const m = new Map<string, number>(); for (const l of doPeriodo) { const k = f(l) || 'Não informado'; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([nome, valor]) => ({ nome, valor })); };
  const bloco = (t: string, explica: string, c: Html) => html`<section class="cartela"><header><h2>${t}</h2></header><p class="quieto explica">${explica}</p>${c}</section>`;
  const pct = (n: number) => (doPeriodo.length ? Math.round((n / doPeriodo.length) * 100) : 0);
  const sem = doPeriodo.filter((l) => !l.site).length, dono = doPeriodo.filter((l) => l.contato).length, tel = doPeriodo.filter((l) => l.telefone || l.whatsapp).length;
  const hoje = new Date();
  const meses = Array.from({ length: 6 }, (_, i) => new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)).filter((m) => leads.some((l) => Date.parse(l.criado_em) < new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime()));
  const selo = { melhor: 'trend-up', pior: 'trend-down', igual: 'equals', primeiro: 'flag', vazio: 'minus' }[v.estado];

  const corpo = html`<div class="barra"><div class="abas">${([[7, '7 dias'], [30, '30 dias'], [90, '3 meses'], [365, '1 ano']] as const).map(([d, n]) => html`<a href="/relatorios?dias=${d}" ${!escolhido && d === dias ? html`aria-current="true"` : ''}>${n}</a>`)}</div>
    <form class="linha datas" action="/relatorios"><label>De<input type="date" name="de" value="${iso(p.de)}" max="${iso(hoje)}" required></label><label>até<input type="date" name="ate" value="${iso(mais(p.ate, -1))}" max="${iso(hoje)}" required></label><button class="botao">Gerar relatório</button></form></div>
  <section class="veredito foi-${v.estado}"><div class="selo">${icone(selo)}</div><div><p>${faixa(p)}</p><h2>${v.titulo}</h2><p>${v.texto}</p></div>
    ${v.dicas.length ? html`<div class="dicas"><h3>O que fazer agora</h3><ul>${v.dicas.map((d) => html`<li>${d}</li>`)}</ul></div>` : ''}</section>
  <section class="cartela"><header><h2>Todos os números, explicados</h2><span class="quieto">Comparado com ${faixa(antes)}</span></header>
    <div class="rolagem"><table class="tabela relatorio"><thead><tr><th>Indicador</th><th class="direita">Neste período</th><th class="direita">No anterior</th><th>Mudança</th><th>O que significa</th></tr></thead><tbody>${itens.map((i) => html`<tr><td><b>${i.nome}</b></td><td class="direita forte">${i.atual}</td><td class="direita quieto">${i.antes}</td><td>${variacao(i)}</td><td class="quieto">${i.explica}</td></tr>`)}</tbody></table></div></section>
  <div class="meias">
    ${total <= 92 ? html`<div class="inteira">${bloco('Leads encontrados por dia', doPeriodo.length ? `Média de ${(doPeriodo.length / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por dia. Dias vazios são dias sem busca.` : 'Nenhuma busca neste período.', colunasPorDia(doPeriodo.map((l) => l.criado_em), total, mais(p.ate, -1)))}</div>` : ''}
    ${bloco('CRM hoje: leads por etapa', 'Mostra onde os leads estão parados agora, de qualquer data.', barras(colunas.map((c) => ({ nome: c.nome, valor: crm.filter((l) => l.coluna_id === c.id).length, link: `/leads?coluna=${c.id}` }))))}
    ${bloco('CRM hoje: valor por etapa', 'Quanto dinheiro há em cada etapa agora.', barras(colunas.map((c) => { const s = crm.filter((l) => l.coluna_id === c.id).reduce((x, l) => x + l.valor, 0); return { nome: c.nome, valor: s, texto: reais(s) }; })))}
    ${doPeriodo.length ? html`${bloco('Nichos', 'Os segmentos que mais apareceram nas buscas do período.', barras(agrupar((l) => l.categoria)))}${bloco('Cidades', 'De onde são os leads encontrados.', barras(agrupar((l) => l.cidade)))}
    ${bloco('Fontes', 'De onde veio cada lead. Mostra qual integração rende mais.', barras(agrupar((l) => ORIGENS[l.origem] ?? l.origem)))}
    ${bloco('Qualidade dos dados', `${pct(sem)}% não têm site conhecido, e são os candidatos a comprar um.`, barras([{ nome: 'Sem site', valor: pct(sem), texto: `${pct(sem)}%` }, { nome: 'Com telefone', valor: pct(tel), texto: `${pct(tel)}%` }, { nome: 'Com nome do dono', valor: pct(dono), texto: `${pct(dono)}%` }], 100))}` : ''}
    ${meses.length ? html`<section class="cartela inteira"><header><h2>Relatórios de cada mês</h2></header><p class="quieto explica">Gerados sozinhos com os dados do sistema. Cada um se compara com o período anterior de mesma duração.</p><ul class="meses">${meses.map((m) => { const fim = new Date(m.getFullYear(), m.getMonth() + 1, 1), per = { de: m, ate: fim, nome: '' }, x = medir(leads, eventos, per), y = medir(leads, eventos, anterior(per)), r = avaliar(comparar(x, y), x, y); return html`<li><a href="/relatorios?de=${iso(m)}&ate=${iso(mais(fim, -1) > hoje ? hoje : mais(fim, -1))}"><b>${m.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</b><span>${numero(x.encontrados)} leads, ${numero(x.ganhos)} ${x.ganhos === 1 ? 'venda' : 'vendas'}</span><em class="${r.estado}">${r.titulo}</em></a></li>`; })}</ul></section>` : ''}
  </div>`;
  return pagina({ id: 'relatorios', titulo: nomePagina('relatorios'), corpo, classe: 'relatorios', acoes: html`<button class="botao" data-imprimir>${icone('printer')}Salvar em PDF</button>` });
}
