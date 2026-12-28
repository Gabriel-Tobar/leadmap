import { atividadesRecentes } from '../dados/atividades.ts';
import { config } from '../dados/config.ts';
import { listarColunas, listarLeads, noFunil } from '../dados/leads.ts';
import { tarefasAbertas } from '../dados/tarefas.ts';
import { temExemplos } from '../servicos/exemplos.ts';
import { haQuanto, numero, reais } from '../servicos/formatos.ts';
import { anterior, carregarEventos, comparar, medir, ultimosDias, type Medidas } from '../servicos/relatorio.ts';
import { html, icone, type Html } from './html.ts';
import { nomePagina, pagina } from './layout.ts';
import { atalhosContato, barras, etapa, linhaAtividade, linhaTarefa, semanas, variacao } from './pecas.ts';

export async function telaInicio(): Promise<string> {
  const c = config(), ver = c.inicio;
  const [leads, colunas, tarefas, eventos, novidades, exemplos] = await Promise.all([listarLeads(), listarColunas(), tarefasAbertas(), carregarEventos(), atividadesRecentes(5), temExemplos()]);
  const crm = noFunil(leads);
  const abertos = crm.filter((l) => l.coluna.tipo === 'aberto');
  const p = ultimosDias(30);
  const itens = comparar(medir(leads, eventos, p), medir(leads, eventos, anterior(p)));
  const item = (k: keyof Medidas) => itens.find((i) => i.chave === k)!;
  const h = new Date().getHours();
  const saudacao = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const hoje = new Date();
  const noMes = crm.filter((l) => l.coluna.tipo === 'ganho' && l.fechado_em && new Date(l.fechado_em) >= new Date(hoje.getFullYear(), hoje.getMonth(), 1)).reduce((s, l) => s + l.valor, 0);
  const meta = c.negocio.meta * 100;
  const melhores = leads.filter((l) => !l.ultimo_contato && (!l.no_crm || l.coluna.tipo === 'aberto')).sort((a, b) => b.pontos - a.pontos).slice(0, 5);
  const parte = (f: (l: (typeof leads)[number]) => unknown) => leads.filter(f).length;
  const agrupar = (f: (l: (typeof leads)[number]) => string | null) => { const m = new Map<string, number>(); for (const l of leads) { const k = f(l); if (k) m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, valor]) => ({ nome, valor })); };
  const kpi = (k: keyof Medidas, nome: string, ic: string, link: string, forte = false): Html => html`<a class="kpi ${forte ? 'forte' : ''}" href="${link}"><header><span>${nome}</span><i>${icone(ic)}</i></header><strong>${item(k).atual}</strong><p>${variacao(item(k))}<span>em 30 dias</span></p></a>`;

  const corpo = html`
  ${ver.banner ? html`<section class="saudacao ${c.banner.imagem ? 'com-imagem' : ''}">${c.banner.imagem ? html`<img src="${c.banner.imagem}" alt="">` : ''}<div><h2>${c.banner.titulo || saudacao}</h2><p>${c.banner.texto || 'Veja o que mudou nos seus leads, nas vendas e nas tarefas.'}</p></div>
    <div class="linha">${!leads.length ? html`<button class="botao" data-acao="POST /api/exemplos" data-depois="recarregar">Ver com exemplos</button>` : ''}${c.banner.botao ? html`<a class="botao escuro" href="${c.banner.link}">${icone('arrow-right')}${c.banner.botao}</a>` : ''}</div></section>` : ''}
  ${exemplos ? html`<p class="faixa">Há empresas inventadas no seu CRM, só para você conhecer o sistema. <button class="texto" data-acao="DELETE /api/exemplos" data-depois="recarregar">Remover exemplos</button></p>` : ''}
  <div class="grade">
    ${ver.numeros ? html`<section class="cartela g4 negociacao"><header><h2>Em negociação</h2><a href="/relatorios">Relatório</a></header>
      <strong class="valor">${reais(abertos.reduce((s, l) => s + l.valor, 0))}</strong><p class="quieto">${numero(abertos.length)} ${abertos.length === 1 ? 'lead em aberto' : 'leads em aberto'} no CRM</p>
      <div class="par"><a class="botao escuro" href="/buscar">${icone('magnifying-glass')}Buscar leads</a><a class="botao" href="/crm">${icone('kanban')}Abrir CRM</a></div>
      <div class="etapas"><p>Etapas <span>${colunas.length} no total</span></p><div tabindex="0" role="group" aria-label="Etapas do CRM">${colunas.map((x) => { const l = crm.filter((y) => y.coluna_id === x.id); return html`<a href="/crm#coluna-${x.id}" style="--cor:${x.cor}"><span>${x.nome}</span><b>${numero(l.length)}</b><small>${reais(l.reduce((s, y) => s + y.valor, 0))}</small></a>`; })}</div></div></section>
    <section class="g4 kpis" aria-label="Números dos últimos 30 dias">${kpi('encontrados', 'Leads encontrados', 'binoculars', '/leads', true)}${kpi('crm', 'Entraram no CRM', 'kanban', '/crm')}${kpi('contatos', 'Contatos feitos', 'chat-circle', '/relatorios')}${kpi('ganhos', 'Vendas ganhas', 'trophy', '/relatorios')}</section>` : ''}
    ${ver.grafico ? html`<section class="cartela g4"><header><h2>Leads por semana</h2></header>${semanas(leads)}</section>` : ''}
    <div class="g4 pilha">
      ${ver.numeros ? html`<section class="cartela"><header><h2>Meta do mês</h2><a href="/configuracoes?secao=negocio">${meta ? 'Mudar' : 'Definir'}</a></header>${meta ? html`<div class="progresso" role="img" aria-label="${Math.round((noMes / meta) * 100)}% da meta"><i style="width:${Math.min(100, (noMes / meta) * 100).toFixed(1)}%"></i></div><p class="pontas"><span><b>${reais(noMes)}</b> vendidos</span><span>${reais(meta)}</span></p>` : html`<p class="quieto">Diga quanto quer vender por mês e acompanhe aqui. Até agora: ${reais(noMes)}.</p>`}</section>` : ''}
      ${ver.base ? html`<section class="cartela"><header><h2>O que você sabe dos leads</h2><span class="quieto">${numero(leads.length)}</span></header>${leads.length ? html`<ul class="medidores">${([['Telefone', parte((l) => l.telefone || l.whatsapp), 'telefone'], ['Segundo número', parte((l) => l.telefone2), 'telefone2'], ['Nome do dono', parte((l) => l.contato), 'dono'], ['Instagram', parte((l) => l.instagram), 'instagram'], ['Sem site', parte((l) => !l.site), 'sem_site']] as const).map(([n, v, f]) => html`<li><a href="/leads?contato=${f}">${n}</a><i><b style="width:${((v / leads.length) * 100).toFixed(1)}%"></b></i><span>${numero(v)}</span></li>`)}</ul>` : html`<p class="quieto">Faça a primeira busca para preencher.</p>`}</section>` : ''}
      ${ver.oportunidades ? html`<section class="cartela roxa"><header><h2>Quem chamar primeiro</h2><a href="/leads?ordem=pontos">Ver todos</a></header>${melhores.length ? html`<ul>${melhores.map((l) => html`<li><a href="/leads/${l.id}" data-painel="/leads/${l.id}/painel"><b>${l.nome}</b><small>${[l.categoria, l.cidade].filter(Boolean).join(', ')}</small></a><span>${l.pontos}</span></li>`)}</ul>` : html`<p>Os leads que mais combinam com o seu negócio aparecem aqui.</p>`}</section>` : ''}
    </div>
    <div class="g8 pilha">
      ${ver.leads ? html`<section class="cartela"><header><h2>Leads recentes</h2><form action="/leads" class="linha"><label class="busca-pilula">${icone('magnifying-glass')}<input name="q" type="search" placeholder="Procurar" aria-label="Procurar nos leads"></label><a class="botao" href="/leads">Ver todos</a></form></header>
        ${leads.length ? html`<div class="rolagem"><table class="tabela"><thead><tr><th>Lead</th><th>Dono</th><th>Telefone</th><th>Etapa</th><th>Entrou</th><th><span class="oculto">Contato</span></th></tr></thead><tbody>${leads.slice(0, 7).map((l) => html`<tr><td><a class="nome" href="/leads/${l.id}" data-painel="/leads/${l.id}/painel">${l.nome}</a></td><td>${l.contato ?? html`<span class="quieto">Não informado</span>`}</td><td class="numero">${l.telefone ?? html`<span class="quieto">Sem número</span>`}</td><td>${etapa(l)}</td><td><time datetime="${l.criado_em}">${haQuanto(l.criado_em)}</time></td><td>${atalhosContato(l)}</td></tr>`)}</tbody></table></div>` : html`<div class="vazio"><h3>Nenhum lead ainda</h3><p>Escolha um nicho e uma cidade. Tudo o que a busca encontrar aparece aqui.</p><a class="botao principal" href="/buscar">Fazer a primeira busca</a></div>`}</section>` : ''}
      <div class="meias">
        ${ver.tarefas ? html`<section class="cartela"><header><h2>Próximas tarefas</h2><a href="/tarefas">Ver todas</a></header>${tarefas.length ? html`<ul class="lista tarefas">${tarefas.slice(0, 4).map((t) => linhaTarefa(t))}</ul>` : html`<p class="quieto">Nada pendente. Marque um retorno na ficha de um lead.</p>`}</section>` : ''}
        ${ver.novidades ? html`<section class="cartela"><header><h2>Novidades</h2></header>${novidades.length ? html`<ul class="atividades">${novidades.map(linhaAtividade)}</ul>` : html`<p class="quieto">Buscas, contatos e mudanças no CRM aparecem aqui.</p>`}</section>` : ''}
        ${ver.base && leads.length ? html`<section class="cartela"><header><h2>Nichos</h2></header>${barras(agrupar((l) => l.categoria))}</section><section class="cartela"><header><h2>Cidades</h2></header>${barras(agrupar((l) => l.cidade))}</section>` : ''}
      </div>
    </div>
  </div>`;
  return pagina({ id: 'inicio', titulo: nomePagina('inicio'), corpo, classe: 'painel-inicial' });
}
