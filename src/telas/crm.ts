import { leadsDoQuadro, listarCampos, listarColunas, type Campo, type Coluna, type Lead } from '../dados/leads.ts';
import { linkWhatsapp, numero, quando, reais } from '../servicos/formatos.ts';
import { html, icone, type Html } from './html.ts';
import { nomePagina, pagina } from './layout.ts';
import { etiqueta, pontos, TEMPERATURAS } from './pecas.ts';

export function cartao(l: Lead): Html {
  const t = l.proxima_tarefa ? quando(l.proxima_tarefa) : null;
  const zap = linkWhatsapp(l);
  return html`<article class="cartao" draggable="true" data-lead="${l.id}" data-valor="${l.valor}" data-texto="${[l.nome, l.contato, l.cidade, l.categoria, ...l.etiquetas.map((e) => e.nome)].filter(Boolean).join(' ').toLowerCase()}" data-temperatura="${l.temperatura}">
    <header><a href="/leads/${l.id}" data-painel="/leads/${l.id}/painel">${l.nome}</a>${pontos(l.pontos)}</header>
    <p>${[l.categoria, l.cidade].filter(Boolean).join(', ')}</p>
    ${l.contato ? html`<p>${icone('user')} ${l.contato}</p>` : ''}
    ${l.etiquetas.length ? html`<div class="etiquetas">${l.etiquetas.map(etiqueta)}</div>` : ''}
    <footer>${l.valor ? html`<strong>${reais(l.valor)}</strong>` : ''}<span class="temperatura ${l.temperatura}">${TEMPERATURAS[l.temperatura]}</span>${t ? html`<span class="${t.atrasada ? 'alerta' : ''}" title="Próxima tarefa">${icone('calendar-blank')}${t.texto}</span>` : ''}${zap ? html`<a class="botao-icone" href="${zap}" data-externo data-contato="${l.id}:whatsapp" aria-label="WhatsApp de ${l.nome}">${icone('whatsapp-logo')}</a>` : ''}</footer>
  </article>`;
}

function coluna(c: Coluna, leads: Lead[], todas: Coluna[]): Html {
  const total = leads.reduce((s, l) => s + l.valor, 0);
  const i = todas.indexOf(c);
  return html`<section class="coluna" id="coluna-${c.id}" data-coluna="${c.id}" style="--cor:${c.cor}" aria-label="${c.nome}">
    <header><input class="discreto" value="${c.nome}" maxlength="40" data-salvar="/api/colunas/${c.id}" data-campo="nome" aria-label="Nome da coluna"><b data-total class="${c.limite && leads.length > c.limite ? 'alerta' : ''}">${leads.length}${c.limite ? html`/${c.limite}` : ''}</b>
      <details class="menu"><summary class="botao-icone" aria-label="Opções da coluna ${c.nome}">${icone('dots-three')}</summary><div>
        <label>Cor<input type="color" value="${c.cor}" data-salvar="/api/colunas/${c.id}" data-campo="cor" data-depois="recarregar"></label>
        <label>Tipo<select data-salvar="/api/colunas/${c.id}" data-campo="tipo" data-depois="recarregar">${[['aberto', 'Em aberto'], ['ganho', 'Venda ganha'], ['perdido', 'Venda perdida']].map(([v, n]) => html`<option value="${v}" ${v === c.tipo ? html`selected` : ''}>${n}</option>`)}</select></label>
        <label>Limite de leads<input type="number" min="1" max="9999" value="${c.limite ?? ''}" placeholder="Sem limite" data-salvar="/api/colunas/${c.id}" data-campo="limite" data-depois="recarregar"></label>
        ${i > 0 ? html`<button data-acao="POST /api/colunas/${c.id}/mover" data-corpo='{"para":${i - 1}}' data-depois="recarregar">${icone('arrow-left')}Mover para a esquerda</button>` : ''}
        ${i < todas.length - 1 ? html`<button data-acao="POST /api/colunas/${c.id}/mover" data-corpo='{"para":${i + 1}}' data-depois="recarregar">${icone('arrow-right')}Mover para a direita</button>` : ''}
        ${todas.length > 1 ? html`<button class="perigo" data-acao="DELETE /api/colunas/${c.id}" data-confirma="Excluir a coluna ${c.nome}?" data-detalhe="${leads.length ? `Os ${leads.length} leads dela vão para ${todas[i ? 0 : 1]!.nome}.` : 'Ela está vazia.'}" data-botao="Excluir coluna" data-depois="recarregar">${icone('trash')}Excluir coluna</button>` : ''}
      </div></details>
      <p data-soma>${total ? reais(total) : 'Sem valor'}</p></header>
    <div class="cartoes">${leads.map(cartao)}</div>
    <form class="cartao-novo" data-api="POST /api/leads" data-depois="recarregar"><input type="hidden" name="coluna_id" value="${c.id}"><input name="nome" required maxlength="200" placeholder="Adicionar lead" aria-label="Adicionar lead em ${c.nome}"></form>
  </section>`;
}

export function entradaCampo(c: Campo, l: Lead): Html {
  const v = l.extras[c.id] ?? '';
  const a = html`data-salvar="/api/leads/${l.id}" data-campo="extra_${c.id}" aria-label="${c.nome}"`;
  if (c.tipo === 'lista') return html`<select ${a}><option value="">Escolher</option>${[...new Set([...c.opcoes, ...(v ? [v] : [])])].map((o) => html`<option ${o === v ? html`selected` : ''}>${o}</option>`)}</select>`;
  if (c.tipo === 'sim_nao') return html`<select ${a}><option value=""></option>${['Sim', 'Não'].map((o) => html`<option ${o === v ? html`selected` : ''}>${o}</option>`)}</select>`;
  return html`<input ${a} value="${v}" type="${c.tipo === 'data' ? 'date' : c.tipo === 'numero' ? 'number' : 'text'}" ${c.tipo === 'numero' ? html`step="any"` : ''}>`;
}

function tabela(leads: Lead[], colunas: Coluna[], campos: Campo[]): Html {
  const fixos: [keyof Lead, string, string?][] = [['nome', 'Nome', 'grande'], ['contato', 'Dono'], ['telefone', 'Telefone'], ['telefone2', 'Segundo número'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail', 'grande'], ['site', 'Site', 'grande'], ['categoria', 'Segmento'], ['cidade', 'Cidade']];
  return html`<div class="planilha"><table><thead><tr>${fixos.map(([, n, k]) => html`<th class="${k ?? ''}">${n}</th>`)}<th>Etapa</th><th>Temperatura</th><th>Valor (R$)</th>${campos.map((c) => html`<th>${c.nome}</th>`)}<th><span class="oculto">Abrir</span></th></tr></thead><tbody>
  ${leads.map((l) => html`<tr data-texto="${[l.nome, l.contato, l.cidade, l.categoria].filter(Boolean).join(' ').toLowerCase()}">${fixos.map(([k, n]) => html`<td><input value="${l[k] as string}" data-salvar="/api/leads/${l.id}" data-campo="${k}" aria-label="${n} de ${l.nome}"></td>`)}
    <td><select data-salvar="/api/leads/${l.id}/mover" data-campo="coluna_id" data-metodo="POST" aria-label="Etapa de ${l.nome}">${colunas.map((c) => html`<option value="${c.id}" ${c.id === l.coluna_id ? html`selected` : ''}>${c.nome}</option>`)}</select></td>
    <td><select data-salvar="/api/leads/${l.id}" data-campo="temperatura" aria-label="Temperatura de ${l.nome}">${Object.entries(TEMPERATURAS).map(([v, n]) => html`<option value="${v}" ${v === l.temperatura ? html`selected` : ''}>${n}</option>`)}</select></td>
    <td><input class="direita" inputmode="decimal" value="${(l.valor / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}" data-salvar="/api/leads/${l.id}" data-campo="valor" aria-label="Valor de ${l.nome}"></td>
    ${campos.map((c) => html`<td>${entradaCampo(c, l)}</td>`)}<td><a class="botao-icone" href="/leads/${l.id}" data-painel="/leads/${l.id}/painel" aria-label="Abrir ${l.nome}">${icone('arrow-square-out')}</a></td></tr>`)}
  </tbody></table></div>`;
}

export async function telaCrm(ver: string): Promise<string> {
  const [colunas, leads, campos] = await Promise.all([listarColunas(), leadsDoQuadro(), listarCampos()]);
  const planilha = ver === 'planilha';
  const corpo = html`<div class="barra">
    <div class="abas"><a href="/crm" ${planilha ? '' : html`aria-current="true"`}>${icone('kanban')}Quadro</a><a href="/crm?ver=planilha" ${planilha ? html`aria-current="true"` : ''}>${icone('table')}Planilha</a></div>
    <input type="search" data-filtrar placeholder="Filtrar por nome, cidade ou etiqueta" aria-label="Filtrar">
    <p class="quieto">${numero(leads.length)} leads</p>
    <a class="texto" href="/configuracoes?secao=campos">Editar campos</a>
  </div>
  ${planilha ? tabela(leads, colunas, campos) : html`<div class="quadro">${colunas.map((c) => coluna(c, leads.filter((l) => l.coluna_id === c.id), colunas))}
    <form class="coluna-nova" data-api="POST /api/colunas" data-depois="recarregar"><input name="nome" required maxlength="40" placeholder="Nova coluna" aria-label="Nome da nova coluna"><button class="botao">Criar</button></form></div>`}`;
  return pagina({ id: 'crm', titulo: nomePagina('crm'), corpo, classe: 'cheia crm', scripts: ['crm'] });
}
