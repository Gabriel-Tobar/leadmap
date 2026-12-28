import type { Atividade } from '../dados/atividades.ts';
import type { Lead } from '../dados/leads.ts';
import type { Tarefa } from '../dados/tarefas.ts';
import { TIPOS_TAREFA } from '../dados/tarefas.ts';
import type { Item } from '../servicos/relatorio.ts';
import { haQuanto, linkWhatsapp, numero, quando } from '../servicos/formatos.ts';
import { html, icone, type Html } from './html.ts';

export const TEMPERATURAS = { quente: 'Quente', morno: 'Morno', frio: 'Frio' } as const;

export const pontos = (n: number): Html => html`<span class="pontos" data-nivel="${n >= 70 ? 'alto' : n >= 40 ? 'medio' : 'baixo'}" title="${n} de 100 no seu cliente ideal"><i style="--n:${n}"></i>${n}</span>`;
/** Mudança com seta e palavra, para não depender só da cor. */
export function variacao(i: Item): Html {
  const seta = i.direcao === 'subiu' || i.direcao === 'novo' ? 'arrow-up' : i.direcao === 'caiu' ? 'arrow-down' : 'equals';
  const texto = i.antes === 'Sem dados' || i.atual === 'Sem dados' ? 'sem comparação' : i.direcao === 'igual' ? 'igual' : i.variacao === null ? 'novo' : `${Math.abs(i.variacao)}${i.chave === 'aproveitamento' ? ' pontos' : '%'}`;
  return html`<span class="variacao ${i.direcao === 'igual' ? '' : i.bom ? 'boa' : 'ruim'}">${icone(seta)}${texto}</span>`;
}
export const etapa = (l: Lead): Html => l.no_crm ? html`<span class="etapa" style="--cor:${l.coluna.cor}">${l.coluna.nome}</span>` : html`<span class="etapa fora">Fora do CRM</span>`;
export function linkInstagram(v: string | null): string | null {
  const u = (v ?? '').trim().replace(/^@/, '').replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').split(/[/?#]/)[0]!;
  return /^[a-z0-9._]{1,30}$/i.test(u) ? `https://www.instagram.com/${u}` : null;
}
export const etiqueta = (e: { nome: string; cor: string }): Html => html`<span class="etiqueta" style="--cor:${e.cor}">${e.nome}</span>`;
export const estrelas = (nota: number | null, total: number | null): Html | string => nota == null ? '' : html`<span class="nota">${icone('star')}${nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}${total != null ? html` <small>(${numero(total)})</small>` : ''}</span>`;

export function atalhosContato(l: Lead): Html {
  const zap = linkWhatsapp(l), insta = linkInstagram(l.instagram);
  return html`<span class="atalhos">
    ${zap ? html`<a class="botao-icone" href="${zap}" data-externo data-contato="${l.id}:whatsapp" aria-label="WhatsApp de ${l.nome}" title="WhatsApp">${icone('whatsapp-logo')}</a>` : ''}
    ${l.telefone ? html`<a class="botao-icone" href="tel:${l.telefone.replace(/[^\d+]/g, '')}" data-externo data-contato="${l.id}:ligacao" aria-label="Ligar para ${l.nome}" title="Ligar">${icone('phone')}</a>` : ''}
    ${l.email ? html`<a class="botao-icone" href="mailto:${l.email}" data-externo data-contato="${l.id}:email" aria-label="E-mail para ${l.nome}" title="E-mail">${icone('envelope-simple')}</a>` : ''}
    ${insta ? html`<a class="botao-icone" href="${insta}" data-externo aria-label="Instagram de ${l.nome}" title="Instagram">${icone('instagram-logo')}</a>` : ''}
  </span>`;
}

const ICONES: Record<string, string> = { criado: 'map-pin-plus', movido: 'arrow-right', ganho: 'trophy', perdido: 'x-circle', nota: 'note-pencil', contato: 'chat-circle', tarefa: 'check-circle', busca: 'binoculars', completado: 'magic-wand' };
export const linhaAtividade = (a: Atividade): Html => html`<li>${icone(ICONES[a.tipo] ?? 'dot-outline')}<div>${a.lead ? html`<a href="/leads/${a.lead_id}" data-painel="/leads/${a.lead_id}/painel">${a.lead}</a>` : ''}<p>${a.texto}</p></div><time datetime="${a.criado_em}">${haQuanto(a.criado_em)}</time></li>`;

export function linhaTarefa(t: Tarefa, mostrarLead = true): Html {
  const q = quando(t.vence_em);
  return html`<li class="tarefa ${t.concluida_em ? 'feita' : ''}">
    <input type="checkbox" ${t.concluida_em ? html`checked` : ''} data-salvar="/api/tarefas/${t.id}" data-campo="concluida" data-depois="recarregar" aria-label="Concluir: ${t.titulo}">
    <div><input class="discreto" value="${t.titulo}" data-salvar="/api/tarefas/${t.id}" data-campo="titulo" aria-label="Título da tarefa" maxlength="200">
    <p><span>${TIPOS_TAREFA[t.tipo] ?? 'Tarefa'}</span>${mostrarLead && t.lead ? html`<a href="/leads/${t.lead_id}" data-painel="/leads/${t.lead_id}/painel">${t.lead}</a>` : ''}</p></div>
    <label class="data ${!t.concluida_em && q.atrasada ? 'atrasada' : ''}"><span>${q.texto}</span><input type="datetime-local" value="${t.vence_em ?? ''}" data-salvar="/api/tarefas/${t.id}" data-campo="vence_em" data-depois="recarregar" aria-label="Prazo de ${t.titulo}"></label>
    <button class="botao-icone" data-acao="DELETE /api/tarefas/${t.id}" data-depois="recarregar" aria-label="Excluir tarefa ${t.titulo}">${icone('trash')}</button>
  </li>`;
}
export const formTarefa = (leadId?: number): Html => html`<form class="nova-tarefa" data-api="POST /api/tarefas" data-depois="recarregar">
  ${leadId ? html`<input type="hidden" name="lead_id" value="${leadId}">` : ''}
  <input name="titulo" required maxlength="200" placeholder="O que precisa ser feito?" aria-label="Nova tarefa">
  <select name="tipo" aria-label="Tipo">${Object.entries(TIPOS_TAREFA).map(([v, n]) => html`<option value="${v}">${n}</option>`)}</select>
  <input name="vence_em" type="datetime-local" aria-label="Prazo">
  <button class="botao">Adicionar</button>
</form>`;

/** Barras horizontais com rótulo e número sempre visíveis; uma cor só, porque o que se compara é o tamanho. */
export function barras(itens: { nome: string; valor: number; texto?: string; link?: string }[], teto = 0): Html {
  const max = teto || Math.max(1, ...itens.map((i) => i.valor));
  return html`<ul class="barras">${itens.map((i) => html`<li><span>${i.link ? html`<a href="${i.link}">${i.nome}</a>` : i.nome}</span><i><b style="width:${((i.valor / max) * 100).toFixed(1)}%"></b></i><strong>${i.texto ?? numero(i.valor)}</strong></li>`)}</ul>`;
}
export function colunasPorDia(datas: string[], dias: number, ultimo = new Date()): Html {
  const porDia = new Map<string, number>();
  const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  for (const d of datas) { const k = chave(new Date(d)); porDia.set(k, (porDia.get(k) ?? 0) + 1); }
  const serie = Array.from({ length: dias }, (_, i) => { const d = new Date(ultimo); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (dias - 1 - i)); return { d, n: porDia.get(chave(d)) ?? 0 }; });
  const max = Math.max(1, ...serie.map((s) => s.n));
  const dia = (d: Date) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
  return html`<figure class="dias"><div class="dias-topo"><span>${max}</span></div><div class="dias-barras" role="img" aria-label="Novos leads por dia em ${dias} dias, total ${serie.reduce((s, x) => s + x.n, 0)}">${serie.map((s) => html`<div data-dica="${dia(s.d)}: ${s.n} ${s.n === 1 ? 'lead' : 'leads'}"><i style="height:${((s.n / max) * 100).toFixed(1)}%"></i></div>`)}</div><figcaption><span>${dia(serie[0]!.d)}</span><span>${dia(serie.at(-1)!.d)}</span></figcaption></figure>`;
}

/** Oito semanas em barras empilhadas: quem foi para o CRM embaixo, o restante hachurado em cima. */
export function semanas(leads: Lead[]): Html {
  const fim = new Date(); fim.setHours(24, 0, 0, 0);
  const serie = Array.from({ length: 8 }, (_, i) => {
    const ate = new Date(fim); ate.setDate(ate.getDate() - (7 - i) * 7);
    const de = new Date(ate); de.setDate(de.getDate() - 7);
    const l = leads.filter((x) => Date.parse(x.criado_em) >= de.getTime() && Date.parse(x.criado_em) < ate.getTime());
    return { de, crm: l.filter((x) => x.no_crm).length, fora: l.filter((x) => !x.no_crm).length };
  });
  const maior = Math.max(...serie.map((s) => s.crm + s.fora), 4);
  const passo = [1, 2, 5].flatMap((n) => [1, 10, 100, 1000].map((m) => n * m)).sort((a, b) => a - b).find((n) => n * 4 >= maior) ?? Math.ceil(maior / 4);
  const teto = passo * 4, pc = (n: number) => ((n / teto) * 100).toFixed(1), dia = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return html`<figure class="semanas"><figcaption><span class="lg crm">No CRM</span><span class="lg fora">Fora do CRM</span></figcaption><div class="eixo">${[4, 3, 2, 1, 0].map((n) => html`<span>${numero(n * passo)}</span>`)}</div>
    <div class="semanas-barras" role="img" aria-label="Leads por semana: ${serie.map((s) => `${dia(s.de)}, ${s.crm + s.fora}`).join('; ')}">${serie.map((s) => html`<div data-dica="Semana de ${dia(s.de)}: ${s.crm} no CRM, ${s.fora} fora"><i class="fora" style="height:${pc(s.fora)}%"></i><i class="crm" style="height:${pc(s.crm)}%"></i></div>`)}</div>
    <div class="semanas-dias">${serie.map((s) => html`<span>${dia(s.de)}</span>`)}</div></figure>`;
}
