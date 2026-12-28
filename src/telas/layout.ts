import { config, PAGINAS } from '../dados/config.ts';
import { tarefasAbertas } from '../dados/tarefas.ts';
import { quando } from '../servicos/formatos.ts';
import { tokenDaPagina } from '../seguranca/http.ts';
import { html, icone, simbolo, type Html } from './html.ts';

export const nomePagina = (id: string): string => config().menu.find((m) => m.id === id)?.nome ?? 'Configurações';

export function vazio(titulo: string, texto: string, acoes: unknown = ''): Html {
  return html`<div class="vazio">${simbolo()}<h3>${titulo}</h3><p>${texto}</p>${acoes ? html`<div class="linha">${acoes}</div>` : ''}</div>`;
}
/** Cor de texto que contrasta com um fundo hexadecimal. */
const claroSobre = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.25;
};

export const variaveisDaMarca = (cor: string): string => `--marca:${cor};--sobre-marca:${claroSobre(cor) ? '#ffffff' : '#17141f'}`;

export async function pagina(o: { id: string; titulo: string; corpo: Html; acoes?: Html; classe?: string; scripts?: string[]; cabeca?: boolean }): Promise<string> {
  const c = config();
  const s = c.sistema;
  const atrasadas = (await tarefasAbertas()).filter((t) => t.vence_em && (quando(t.vence_em).atrasada || quando(t.vence_em).texto.startsWith('Hoje'))).length;
  const paginas = c.menu.filter((m) => m.visivel).map((m) => ({ ...PAGINAS.find((p) => p.id === m.id)!, nome: m.nome }));
  const item = (p: { id: string; nome: string; rota: string; icone: string }) => html`<a href="${p.rota}" class="nav-item" ${p.id === o.id ? html`aria-current="page"` : ''}>${icone(p.icone)}<span>${p.nome}</span>${p.id === 'tarefas' && atrasadas ? html`<b class="nav-conta" title="Para hoje ou atrasadas">${atrasadas}</b>` : ''}</a>`;
  return `<!doctype html>${html`<html lang="pt-BR" data-tema="${s.tema}" data-densidade="${s.densidade}" ${s.animacoes ? '' : html`data-parado`} style="${variaveisDaMarca(s.cor)}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="${s.tema === 'claro' ? 'light' : 'dark'}">
<meta name="leadmap" content="${tokenDaPagina()}">
<title>${o.titulo} · ${s.nome}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/publico/css/leaflet.css"><link rel="stylesheet" href="/publico/css/app.css">
<script src="/publico/js/abertura.js"></script>
<script type="module" src="/publico/js/app.js"></script>
${(o.scripts ?? []).map((x) => html`<script type="module" src="/publico/js/${x}.js"></script>`)}
</head>
<body>
${s.abertura ? html`<div class="abertura" id="abertura" aria-hidden="true">${simbolo('gira')}<p>${s.nome}</p></div>` : ''}
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<aside class="lateral" id="lateral">
  <a class="marca" href="/" aria-label="${s.nome}, página inicial">${s.logo ? html`<img src="${s.logo}" alt="">` : html`${simbolo()}<span style="--letras:${Math.max(7, s.nome.length)}">${s.nome}</span>`}</a>
  <nav aria-label="Páginas">${paginas.map(item)}</nav>
  <div class="lateral-pe">${item({ id: 'configuracoes', nome: 'Configurações', rota: '/configuracoes', icone: 'sliders-horizontal' })}</div>
</aside>
<div class="palco">
  <header class="topo">
    <button class="botao-icone so-movel" data-lateral aria-label="Abrir menu">${icone('list')}</button>
    <h1>${o.titulo}</h1>
    <div class="topo-acoes">
      <button class="procurar" data-procurar>${icone('magnifying-glass')}<span>Procurar lead</span><kbd>Ctrl K</kbd></button>
      <div class="tema" role="group" aria-label="Tema">${([['claro', 'sun', 'Tema claro'], ['escuro', 'moon', 'Tema escuro']] as const).map(([v, i, n]) => html`<button aria-pressed="${v === s.tema ? 'true' : 'false'}" title="${n}" aria-label="${n}" data-acao="PATCH /api/config" data-corpo='{"secao":"sistema","campo":"tema","valor":"${v}"}' data-depois="tudo">${icone(i)}</button>`)}</div>
      ${o.acoes ?? ''}
      <button class="botao principal" data-modal="#novo-lead">${icone('plus')}<span>Novo lead</span></button>
    </div>
  </header>
  <main id="conteudo" class="${o.classe ?? ''}" tabindex="-1">${o.corpo}</main>
</div>
<aside class="painel" id="painel" aria-label="Ficha do lead" hidden></aside>
<dialog id="novo-lead"><form data-api="POST /api/leads" data-depois="lead">
  <h2>Novo lead</h2>
  <label class="campo largo">Nome da empresa ou pessoa<input name="nome" required maxlength="200" autofocus></label>
  <div class="dupla"><label class="campo">Telefone<input name="telefone" inputmode="tel"></label><label class="campo">E-mail<input name="email" type="email"></label></div>
  <div class="dupla"><label class="campo">Cidade<input name="cidade"></label><label class="campo">Segmento<input name="categoria"></label></div>
  <div class="linha fim"><button type="button" class="botao" data-fechar>Cancelar</button><button class="botao principal">Criar lead</button></div>
</form></dialog>
<dialog id="procurar" class="paleta"><label class="paleta-campo">${icone('magnifying-glass')}<input type="search" placeholder="Nome, telefone, cidade ou segmento" aria-label="Procurar lead" autocomplete="off"></label><div class="paleta-lista" role="listbox"></div></dialog>
<dialog id="confirmar"><form method="dialog"><h2></h2><p></p><div class="linha fim"><button class="botao" value="nao">Cancelar</button><button class="botao perigo" value="sim"></button></div></form></dialog>
<div class="avisos" id="avisos" role="status" aria-live="polite"></div>
<div class="desligado" id="desligado" role="alert" hidden>${simbolo('quebrado')}<h2>Sem conexão</h2><p>Seus dados estão guardados. Confira a internet; esta tela volta sozinha quando a conexão voltar.</p></div>
</body></html>`}`;
}

export function telaErro(codigo: number, titulo: string, texto: string): Promise<string> {
  return pagina({
    id: '', titulo: codigo === 404 ? 'Fora do mapa' : 'Erro', classe: 'tela-erro',
    corpo: html`<section class="erro"><canvas data-aneis="erro" aria-hidden="true"></canvas><div>${simbolo('quebrado')}<h2>${titulo}</h2><p>${texto}</p><div class="linha"><a class="botao principal" href="/">Voltar ao início</a><button class="botao" data-recarregar>Tentar de novo</button></div></div></section>`,
  });
}
