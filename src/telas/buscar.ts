import { config } from '../dados/config.ts';
import { listarColunas, listarEtiquetas, ORIGENS, type Etiqueta, type Lead } from '../dados/leads.ts';
import { SEGMENTOS } from '../integracoes/segmentos.ts';
import { FONTES, fontesAtivas, listarBuscas, type Busca } from '../servicos/busca.ts';
import { emFila } from '../servicos/completar.ts';
import { dominio, enderecoSite, haQuanto, numero } from '../servicos/formatos.ts';
import { html, icone, simbolo, type Html } from './html.ts';
import { nomePagina, pagina } from './layout.ts';
import { atalhosContato, estrelas, etapa, etiqueta, linkInstagram, pontos } from './pecas.ts';

/** Escolher uma etiqueta aqui é o que leva o lead para o CRM. */
export function escolherEtiqueta(l: Lead, etiquetas: Etiqueta[]): Html {
  const livres = etiquetas.filter((e) => !l.etiquetas.some((x) => x.id === e.id));
  return html`<select class="pilula" data-etiquetar="${l.id}" aria-label="Etiquetar ${l.nome}"><option value="">${l.etiquetas.length ? 'Outra etiqueta' : 'Etiquetar'}</option>${livres.map((e) => html`<option value="${e.id}">${e.nome}</option>`)}</select>`;
}

const linha = (l: Lead, etiquetas: Etiqueta[]): Html => {
  const insta = linkInstagram(l.instagram);
  return html`<li class="achado" data-id="${l.id}" data-lat="${l.lat}" data-lng="${l.lng}" data-nome="${l.nome}" data-telefone="${l.telefone || l.whatsapp ? 1 : 0}" data-telefone2="${l.telefone2 ? 1 : 0}" data-site="${l.site ? 1 : 0}" data-instagram="${l.instagram ? 1 : 0}" data-dono="${l.contato ? 1 : 0}" data-salvo="${l.no_crm}">
  <input type="checkbox" aria-label="Selecionar ${l.nome}">
  <div><h3><a href="/leads/${l.id}" data-painel="/leads/${l.id}/painel">${l.nome}</a>${estrelas(l.nota, l.avaliacoes)}</h3>
    <p>${[l.endereco, l.bairro, l.cidade].filter(Boolean).join(', ') || 'Endereço não informado'}</p>
    <dl><div><dt>Dono</dt><dd>${l.contato ?? html`<span class="quieto">Não informado</span>`}</dd></div>
      <div><dt>Telefone</dt><dd>${l.telefone ?? l.whatsapp ?? html`<span class="quieto">Não informado</span>`}</dd></div>
      <div><dt>Segundo número</dt><dd>${l.telefone2 ?? html`<span class="quieto">Não tem</span>`}</dd></div>
      <div><dt>Site</dt><dd>${l.site ? html`<a href="${enderecoSite(l.site)}" data-externo>${dominio(l.site)}</a>` : html`<b class="oportunidade">Nenhum encontrado</b>`}</dd></div>
      <div><dt>Instagram</dt><dd>${insta ? html`<a href="${insta}" data-externo>@${insta.split('/').pop()}</a>` : html`<span class="quieto">Não encontrado</span>`}</dd></div></dl></div>
  <div class="achado-lado">${pontos(l.pontos)}${atalhosContato(l)}${l.no_crm ? html`<span class="etiquetas">${l.etiquetas.map(etiqueta)}</span>${etapa(l)}` : ''}${escolherEtiqueta(l, etiquetas)}</div>
</li>`;
};

export async function resultados(b: Busca, avisos: string[] = []): Promise<Html> {
  const [etiquetas, pendentes] = await Promise.all([listarEtiquetas(), emFila()]);
  const chip = (f: string, n: string) => html`<label class="chave"><input type="checkbox" data-filtro="${f}">${n}</label>`;
  return html`<div data-busca="${b.id}" data-lat="${b.lat}" data-lng="${b.lng}" data-raio="${b.raio}" data-pendentes="${pendentes}">
  ${avisos.map((a) => html`<p class="faixa">${a}</p>`)}
  ${pendentes ? html`<p class="faixa andamento">${simbolo('gira')}Completando os dados de ${pendentes} ${pendentes === 1 ? 'lead' : 'leads'}. A lista se atualiza sozinha.</p>` : ''}
  ${b.leads.length ? html`<div class="filtros-rapidos" role="group" aria-label="Mostrar só">${chip('sem-site', 'Sem site')}${chip('instagram', 'Com Instagram')}${chip('telefone', 'Com telefone')}${chip('telefone2', 'Com segundo número')}${chip('dono', 'Com dono')}${chip('novos', 'Fora do CRM')}</div>
  <div class="selecao"><label class="chave limpa"><input type="checkbox" data-todos>Todos</label><span data-contagem aria-live="polite">${numero(b.leads.length)} leads</span>
    <select class="pilula" data-etiquetar-selecao disabled aria-label="Etiquetar selecionados"><option value="">Etiquetar selecionados</option>${etiquetas.map((e) => html`<option value="${e.id}">${e.nome}</option>`)}</select></div>
  <ol class="achados">${b.leads.map((l) => linha(l, etiquetas))}</ol>`
    : html`<div class="vazio">${simbolo()}<h3>Nenhum lead nesta busca</h3><p>Tire um filtro, aumente o raio ou use um nicho mais comum.</p></div>`}
  </div>`;
}

export async function telaBuscar(b: Busca | null): Promise<string> {
  const [buscas, todas, etiquetas, achados] = await Promise.all([listarBuscas(), listarColunas(), listarEtiquetas(), b && resultados(b)]);
  const ativas = fontesAtivas(), n = config().negocio, f = b?.filtros ?? {};
  const colunas = new Map(todas.map((c) => [c.id, c.nome]));
  const marcar = (nome: string, texto: string, ligado?: boolean) => html`<label class="chave"><input type="checkbox" name="${nome}" ${ligado ? html`checked` : ''}>${texto}</label>`;
  const site = f.site ?? 'sem';
  const corpo = html`<div class="busca">
    <section class="busca-lado">
      <form id="form-busca" class="cartela form-busca">
        <label class="campo">Nicho<input name="termo" list="segmentos" required minlength="3" maxlength="80" placeholder="Restaurante, dentista, oficina" value="${b?.termo ?? n.segmentos.split(/[,;\n]/)[0]!.trim()}"></label>
        <datalist id="segmentos">${SEGMENTOS.map((s) => html`<option value="${s.nome}">`)}</datalist>
        <label class="campo">Cidade e estado<input name="local" required minlength="2" maxlength="120" placeholder="Curitiba, PR" value="${b?.local ?? ''}"></label>
        <label class="campo">Nome do dono<input name="dono" maxlength="80" placeholder="Opcional" value="${f.dono ?? ''}"></label>
        <label class="campo">Quantidade de leads<input name="quantidade" type="number" min="1" max="300" required value="${f.quantidade ?? 30}"></label>
        <fieldset class="segmentado"><legend>Site da empresa</legend><div>${([['sem', 'Não tem'], ['com', 'Tem'], ['', 'Tanto faz']] as const).map(([v, t]) => html`<label><input type="radio" name="site" value="${v}" ${v === site ? html`checked` : ''}>${t}</label>`)}</div></fieldset>
        <fieldset class="precisa"><legend>Precisa ter</legend>${marcar('telefone', 'Telefone', f.telefone ?? true)}${marcar('telefone2', 'Segundo número', f.telefone2)}${marcar('instagram', 'Instagram', f.instagram)}</fieldset>
        <label class="campo">Etiqueta para todos<select name="etiqueta_id"><option value="">Nenhuma, escolho depois</option>${etiquetas.map((e) => html`<option value="${e.id}">${e.nome}${e.coluna_id ? ` (vai para ${colunas.get(e.coluna_id)})` : ''}</option>`)}</select></label>
        <div class="dupla"><label class="campo">Raio no mapa<select name="raio">${[2, 5, 10, 20, 40].map((k) => html`<option value="${k * 1000}" ${k * 1000 === (b?.raio ?? 10000) ? html`selected` : ''}>${k} km</option>`)}</select></label>
        <label class="campo">Fonte<select name="fonte"><option value="todas">Todas (${ativas.length})</option>${FONTES.map((x) => html`<option value="${x}" ${ativas.includes(x) ? '' : html`disabled`} ${b?.fonte === x ? html`selected` : ''}>${ORIGENS[x]}${ativas.includes(x) ? '' : ' (falta a chave)'}</option>`)}</select></label></div>
        <button class="botao principal">${icone('magnifying-glass')}<span>Buscar leads</span></button>
      </form>
      <div id="resultados">${achados ?? html`
        <section class="cartela"><header><h2>Já tem o CNPJ?</h2></header><form class="linha" data-api="POST /api/cnpj" data-depois="lead"><input name="cnpj" required inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" aria-label="CNPJ"><button class="botao">Trazer da Receita</button></form></section>
        <section class="cartela"><header><h2>Buscas anteriores</h2></header>${buscas.length ? html`<ul class="lista">${buscas.map((x) => html`<li><button class="botao-icone ${x.fixada ? 'ligado' : ''}" data-acao="PATCH /api/buscas/${x.id}" data-corpo='{"fixada":${x.fixada ? 'false' : 'true'}}' data-depois="recarregar" aria-label="${x.fixada ? 'Soltar' : 'Fixar'} busca" title="${x.fixada ? 'Soltar' : 'Fixar'}">${icone('push-pin')}</button><div><a href="/buscar?busca=${x.id}">${x.termo} em ${x.local}</a><p>${numero(x.total)} leads, ${haQuanto(x.criado_em)}</p></div><button class="botao-icone" data-acao="DELETE /api/buscas/${x.id}" data-depois="recarregar" aria-label="Excluir busca">${icone('trash')}</button></li>`)}</ul>` : html`<p class="quieto">As buscas ficam guardadas aqui para você voltar nelas.</p>`}</section>`}</div>
    </section>
    <div class="mapa-area"><div id="mapa" aria-label="Mapa dos resultados"></div><div class="mapa-espera" id="mapa-espera" role="status" hidden>${simbolo('gira')}<p>Procurando empresas</p><small>A consulta à Receita Federal leva de 15 a 50 segundos.</small></div></div>
  </div>`;
  return pagina({ id: 'buscar', titulo: nomePagina('buscar'), corpo, classe: 'cheia', scripts: ['buscar'], acoes: b ? html`<a class="botao" href="/buscar">Nova busca</a>` : undefined });
}
