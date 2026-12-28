import { atividadesDoLead } from '../dados/atividades.ts';
import { um } from '../dados/banco.ts';
import { config, REGRAS } from '../dados/config.ts';
import { filtrarLeads, listarCampos, listarColunas, listarEtiquetas, ORIGENS, type FiltroLeads, type Lead } from '../dados/leads.ts';
import { tarefasDoLead } from '../dados/tarefas.ts';
import { dominio, enderecoSite, formatarCnpj, haQuanto, numero, reais } from '../servicos/formatos.ts';
import { pontuar } from '../servicos/pontuacao.ts';
import { escolherEtiqueta } from './buscar.ts';
import { entradaCampo } from './crm.ts';
import { html, icone, type Html } from './html.ts';
import { nomePagina, pagina, vazio } from './layout.ts';
import { atalhosContato, estrelas, etapa, etiqueta, formTarefa, linhaAtividade, linhaTarefa, pontos, TEMPERATURAS } from './pecas.ts';

const opcoes = (itens: [string | number, string][], atual?: string | number) => itens.map(([v, n]) => html`<option value="${v}" ${String(v) === String(atual ?? '') ? html`selected` : ''}>${n}</option>`);

export async function telaLeads(f: FiltroLeads & { pagina?: string }): Promise<string> {
  const [leads, total, etiquetas, colunas] = await Promise.all([filtrarLeads(f), um<{ n: number }>('SELECT count(*) AS n FROM leads WHERE excluido_em IS NULL'), listarEtiquetas(), listarColunas()]);
  const todos = total!.n;
  const POR = 50, paginas = Math.max(1, Math.ceil(leads.length / POR)), p = Math.min(paginas, Math.max(1, Number(f.pagina) || 1));
  const filtro = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== 'pagina') as [string, string][]);
  const corpo = html`<form class="barra" method="get" data-filtros>
    <input type="search" name="q" value="${f.q ?? ''}" placeholder="Nome, telefone, cidade, CNPJ" aria-label="Procurar">
    <select name="coluna" aria-label="Etapa"><option value="">Todas as etapas</option>${opcoes([['fora', 'Fora do CRM']], f.coluna)}${opcoes(colunas.map((c) => [c.id, c.nome]), f.coluna)}</select>
    <select name="origem" aria-label="Fonte"><option value="">Todas as fontes</option>${opcoes(Object.entries(ORIGENS), f.origem)}</select>
    <select name="etiqueta" aria-label="Etiqueta"><option value="">Todas as etiquetas</option>${opcoes(etiquetas.map((e) => [e.id, e.nome]), f.etiqueta)}</select>
    <select name="contato" aria-label="Contato"><option value="">Todos os dados</option>${opcoes([['sem_site', 'Sem site'], ['com_site', 'Com site'], ['telefone', 'Com telefone'], ['telefone2', 'Com segundo número'], ['instagram', 'Com Instagram'], ['dono', 'Com nome do dono'], ['email', 'Com e-mail'], ['sem_contato', 'Nunca contatados']], f.contato)}</select>
    <select name="ordem" aria-label="Ordem">${opcoes([['', 'Mais recentes'], ['pontos', 'Combinam mais'], ['nome', 'Nome'], ['cidade', 'Cidade'], ['valor', 'Maior valor']], f.ordem)}</select>
  </form>
  <div class="lote" hidden><b data-lote-total></b><select data-lote="mover" aria-label="Mover para"><option value="">Mover para</option>${opcoes(colunas.map((c) => [c.id, c.nome]))}</select><select data-lote="etiqueta" aria-label="Etiquetar"><option value="">Etiquetar</option>${opcoes(etiquetas.map((e) => [e.id, e.nome]))}</select><button class="botao pequeno" data-lote="completar">Completar dados</button><button class="botao pequeno perigo" data-lote="excluir">Excluir</button></div>
  ${leads.length ? html`<section class="cartela rolagem"><table class="tabela"><thead><tr><th class="marcar"><input type="checkbox" data-marcar-todos aria-label="Selecionar todos"></th><th>Lead</th><th>Dono</th><th>Contato</th><th>Etapa</th><th>Fonte</th><th>Entrou</th><th><span class="oculto">Ações</span></th></tr></thead><tbody>
  ${leads.slice((p - 1) * POR, p * POR).map((l) => html`<tr><td class="marcar"><input type="checkbox" value="${l.id}" data-marcar aria-label="Selecionar ${l.nome}"></td>
    <td><div class="lead-nome">${pontos(l.pontos)}<div><a href="/leads/${l.id}" data-painel="/leads/${l.id}/painel">${l.nome}</a><p>${[l.categoria, l.cidade].filter(Boolean).join(', ')} ${l.etiquetas.map(etiqueta)}</p></div></div></td>
    <td>${l.contato ?? html`<span class="quieto">Não informado</span>`}</td>
    <td><span class="numero">${l.telefone || l.whatsapp || l.email || html`<span class="quieto">Sem contato</span>`}</span>${l.telefone2 ? html`<p class="numero">${l.telefone2}</p>` : ''}${l.site ? html`<p><a href="${enderecoSite(l.site)}" data-externo>${dominio(l.site)}</a></p>` : ''}</td>
    <td>${etapa(l)}${escolherEtiqueta(l, etiquetas)}</td><td>${ORIGENS[l.origem] ?? l.origem}</td><td><time datetime="${l.criado_em}">${haQuanto(l.criado_em)}</time></td><td>${atalhosContato(l)}</td></tr>`)}
  </tbody></table></section>
  <nav class="paginas" aria-label="Páginas da lista"><span>${numero(leads.length)} de ${numero(todos)} leads</span>${paginas > 1 ? html`${p > 1 ? html`<a class="botao pequeno" href="/leads?${new URLSearchParams([...filtro, ['pagina', String(p - 1)]])}">Anterior</a>` : ''}<span>Página ${p} de ${paginas}</span>${p < paginas ? html`<a class="botao pequeno" href="/leads?${new URLSearchParams([...filtro, ['pagina', String(p + 1)]])}">Próxima</a>` : ''}` : ''}</nav>`
    : todos ? vazio('Nenhum lead com esses filtros', 'Tire um filtro ou procure por outro nome.', html`<a class="botao" href="/leads">Limpar filtros</a>`)
      : vazio('Você ainda não tem leads', 'Busque empresas no mapa, traga uma planilha ou cadastre um lead na mão.', html`<a class="botao principal" href="/buscar">Buscar leads</a><button class="botao" data-modal="#importar">Importar planilha</button>`)}
  <dialog id="importar"><form id="form-csv"><h2>Importar planilha</h2><p>Use um arquivo CSV com os títulos na primeira linha. A coluna Nome é obrigatória; telefone, segundo telefone, dono, e-mail, site, cidade, segmento e valor são reconhecidos pelo título.</p><label class="campo">Arquivo CSV<input type="file" accept=".csv,text/csv" required></label><div class="linha fim"><button type="button" class="botao" data-fechar>Cancelar</button><button class="botao principal">Importar</button></div></form></dialog>`;
  return pagina({ id: 'leads', titulo: nomePagina('leads'), corpo, scripts: ['leads'], acoes: html`<button class="botao" data-modal="#importar">Importar</button><a class="botao" href="/leads/exportar.csv?${filtro}" download>Exportar</a>` });
}

export async function ficha(l: Lead, noPainel: boolean): Promise<Html> {
  const salvar = html`data-salvar="/api/leads/${l.id}"`;
  const campo = (k: keyof Lead, nome: string, tipo = 'text', valor?: string) => html`<label class="campo">${nome}<input type="${tipo}" value="${valor ?? (l[k] as string)}" ${salvar} data-campo="${k}"></label>`;
  const site = enderecoSite(l.site);
  const { motivos } = pontuar(l, config().negocio);
  const [campos, etiquetas, tarefas, colunas, historico] = await Promise.all([listarCampos(), listarEtiquetas(), tarefasDoLead(l.id), listarColunas(), atividadesDoLead(l.id)]);
  const mapa = l.link_mapa ?? (l.lat != null ? `https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lng}#map=18/${l.lat}/${l.lng}` : null);
  return html`<div class="ficha" data-ficha="${l.id}">
  <header class="ficha-topo">${noPainel ? html`<div class="ficha-barra"><a class="botao-icone" href="/leads/${l.id}" aria-label="Abrir em página inteira" title="Página inteira">${icone('arrows-out-simple')}</a><button class="botao-icone" data-fechar-painel aria-label="Fechar ficha">${icone('x')}</button></div>` : ''}
    <textarea class="discreto titulo" rows="1" ${salvar} data-campo="nome" aria-label="Nome do lead" maxlength="200">${l.nome}</textarea>
    <p>${[l.categoria, l.cidade, l.uf].filter(Boolean).join(', ')} ${estrelas(l.nota, l.avaliacoes)}</p>
    <div class="linha">${atalhosContato(l)}${site ? html`<a class="botao-icone" href="${site}" data-externo aria-label="Abrir site" title="Site">${icone('globe-simple')}</a>` : ''}${mapa ? html`<a class="botao-icone" href="${mapa}" data-externo aria-label="Ver no mapa" title="Mapa">${icone('map-pin')}</a>` : ''}
      <button class="botao pequeno" data-acao="POST /api/leads/${l.id}/completar" data-depois="recarregar" title="Procura contatos no site, na Receita Federal e no mapa">${icone('magic-wand')}Completar dados</button></div></header>
  <div class="ficha-corpo"><div>
    <section class="cartela dupla tres"><label class="campo">Etapa<select data-salvar="/api/leads/${l.id}/mover" data-campo="coluna_id" data-metodo="POST" data-depois="recarregar">${l.no_crm ? '' : html`<option value="" selected disabled>Fora do CRM</option>`}${opcoes(colunas.map((c) => [c.id, c.nome]), l.no_crm ? l.coluna_id : undefined)}</select></label>
      <label class="campo">Temperatura<select ${salvar} data-campo="temperatura">${opcoes(Object.entries(TEMPERATURAS), l.temperatura)}</select></label>
      <label class="campo">Valor (R$)<input inputmode="decimal" value="${(l.valor / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}" ${salvar} data-campo="valor"></label></section>
    <section class="cartela"><header><h2>Etiquetas</h2><span class="quieto">Definem a etapa no CRM</span></header><div class="etiquetas">${etiquetas.map((e) => html`<label class="etiqueta escolher" style="--cor:${e.cor}"><input type="checkbox" ${l.etiquetas.some((x) => x.id === e.id) ? html`checked` : ''} data-salvar="/api/leads/${l.id}/etiquetas/${e.id}" data-campo="ligar" data-depois="recarregar">${e.nome}</label>`)}<form data-api="POST /api/etiquetas" data-depois="recarregar"><input type="hidden" name="lead_id" value="${l.id}"><input name="nome" class="mini-entrada" required maxlength="30" placeholder="Nova etiqueta" aria-label="Nova etiqueta"></form></div></section>
    <section class="cartela"><header><h2>Contato</h2></header><div class="dupla">${campo('contato', 'Dono ou responsável')}${campo('cargo', 'Cargo')}${campo('telefone', 'Telefone', 'tel')}${campo('telefone2', 'Segundo número', 'tel')}${campo('whatsapp', 'WhatsApp', 'tel')}${campo('email', 'E-mail', 'email')}${campo('site', 'Site')}${campo('instagram', 'Instagram')}${campo('facebook', 'Facebook')}${campo('linkedin', 'LinkedIn')}</div></section>
    ${campos.length ? html`<section class="cartela"><header><h2>Seus campos</h2></header><div class="dupla">${campos.map((c) => html`<label class="campo">${c.nome}${entradaCampo(c, l)}</label>`)}</div></section>` : ''}
    <section class="cartela"><header><h2>Empresa</h2></header><div class="dupla">${campo('categoria', 'Segmento')}${campo('cnpj', 'CNPJ', 'text', formatarCnpj(l.cnpj))}${campo('razao_social', 'Razão social')}${campo('endereco', 'Endereço')}${campo('bairro', 'Bairro')}${campo('cidade', 'Cidade')}${campo('uf', 'Estado')}${campo('cep', 'CEP')}</div></section>
  </div><div>
    <section class="cartela"><header><h2>Tarefas</h2></header>${tarefas.length ? html`<ul class="lista tarefas">${tarefas.map((t) => linhaTarefa(t, false))}</ul>` : ''}${formTarefa(l.id)}</section>
    <section class="cartela"><header><h2>Combina com o seu negócio</h2>${pontos(l.pontos)}</header><ul class="motivos">${motivos.map((m) => html`<li class="${m.ok ? 'sim' : 'nao'}">${icone(m.ok ? 'check' : 'minus')}${REGRAS[m.regra]}</li>`)}</ul><a href="/configuracoes?secao=negocio">Ajustar critérios</a></section>
    <section class="cartela"><header><h2>Observações</h2></header><textarea rows="4" ${salvar} data-campo="observacoes" aria-label="Observações">${l.observacoes}</textarea></section>
    <section class="cartela"><header><h2>Histórico</h2></header><form class="linha" data-api="POST /api/leads/${l.id}/notas" data-depois="recarregar"><input name="texto" required maxlength="2000" placeholder="Registrar uma nota" aria-label="Nota"><button class="botao">Registrar</button></form><ul class="atividades">${historico.map(linhaAtividade)}</ul></section>
    <button class="botao perigo" data-acao="POST /api/lote" data-corpo='{"acao":"excluir","ids":[${l.id}]}' data-depois="excluido">${icone('trash')}Excluir lead</button>
  </div></div>
  </div>`;
}
export const telaLead = async (l: Lead): Promise<string> => pagina({ id: 'leads', titulo: l.nome, corpo: await ficha(l, false), classe: 'pagina-lead' });
