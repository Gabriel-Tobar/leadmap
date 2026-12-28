import { ligarAneis } from './aneis.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const token = $('meta[name=leadmap]').content;
let ocupado = 0;

/* Conversa com o servidor */
const desligado = (sim) => { const d = $('#desligado'); if (d.hidden === !sim) return; d.hidden = !sim; if (sim) esperarVoltar(); };
async function esperarVoltar() {
  try { if ((await (await fetch('/vivo')).text()) === 'leadmap') return location.reload(); } catch { /* ainda desligado */ }
  setTimeout(esperarVoltar, 2000);
}
/** Pedido de um pedaço de tela. Sem sessão, volta para a entrada. */
const pedaco = async (rota) => { const r = await fetch(rota, { headers: { 'X-Parcial': '1' } }); if (r.status === 401) { location.href = '/entrar'; await new Promise(() => {}); } return r; };
export async function api(metodo, rota, corpo) {
  document.documentElement.toggleAttribute('data-trabalhando', ++ocupado > 0);
  try {
    let r;
    try {
      r = await fetch(rota, { method: metodo, headers: { 'X-LeadMap': token, ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    } catch { desligado(true); throw new Error('Sem conexão com o sistema.'); }
    const j = await r.json().catch(() => ({}));
    if (j.entrar) { location.href = '/entrar'; await new Promise(() => {}); }
    if (j.recarregar) { setTimeout(() => location.reload(), 1200); }
    if (!r.ok) throw new Error(j.erro ?? 'Não deu certo. Tente de novo.');
    return j;
  } finally { document.documentElement.toggleAttribute('data-trabalhando', --ocupado > 0); }
}

/* Avisos */
export function avisar(texto, { erro = false, desfazer } = {}) {
  const el = document.createElement('div');
  el.className = erro ? 'aviso erro' : 'aviso';
  el.append(Object.assign(document.createElement('span'), { textContent: texto }));
  if (desfazer) {
    const b = Object.assign(document.createElement('button'), { className: 'texto', textContent: 'Desfazer' });
    b.onclick = async () => { el.remove(); await tentar(async () => { depois('recarregar', await api('POST', '/api/lote', desfazer)); }); };
    el.append(b);
  }
  $('#avisos').append(el);
  setTimeout(() => { el.classList.add('saindo'); setTimeout(() => el.remove(), 250); }, erro ? 7000 : desfazer ? 9000 : 3500);
}
export async function tentar(f) { try { return await f(); } catch (e) { avisar(e.message, { erro: true }); return undefined; } }

function confirmar(titulo, detalhe, botao) {
  const d = $('#confirmar');
  $('h2', d).textContent = titulo; $('p', d).textContent = detalhe ?? ''; $('[value=sim]', d).textContent = botao ?? 'Confirmar';
  d.returnValue = ''; d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'sim'), { once: true }));
}

/* Atualiza a tela sem piscar */
export async function recarregar() {
  let r;
  try { r = await pedaco(location.href); } catch { return desligado(true); }
  const novo = new DOMParser().parseFromString(await r.text(), 'text/html');
  const main = $('#conteudo'), rolagens = $$('.quadro,.planilha,.cartoes,.busca-lado,.etapas>div', main).map((e) => [e.scrollLeft, e.scrollTop]);
  main.innerHTML = $('#conteudo', novo).innerHTML;
  $$('.quadro,.planilha,.cartoes,.busca-lado,.etapas>div', main).forEach((e, i) => { if (rolagens[i]) [e.scrollLeft, e.scrollTop] = rolagens[i]; });
  $('#lateral nav').innerHTML = $('#lateral nav', novo).innerHTML;
  $('#lateral .marca').innerHTML = $('#lateral .marca', novo).innerHTML;
  prontificar(main);
  dispatchEvent(new Event('tela'));
  if (!painel.hidden) await abrirPainel(painel.dataset.rota, false);
}
export function depois(acao, r = {}) {
  if (r.aviso) avisar(r.aviso, { desfazer: r.desfazer });
  if (acao === 'recarregar') return recarregar();
  if (acao === 'tudo') return location.reload();
  if (acao === 'lead' && r.id) { $$('dialog[open]').forEach((d) => d.close()); recarregar(); return abrirPainel(`/leads/${r.id}/painel`); }
  if (acao === 'excluido') { if (!painel.hidden) { fecharPainel(); return recarregar(); } setTimeout(() => { location.href = '/leads'; }, 1200); }
}

/* Ficha lateral */
const painel = $('#painel');
let voltarFoco = null;
export async function abrirPainel(rota, animar = true) {
  let r;
  try { r = await pedaco(rota); } catch { return desligado(true); }
  if (!r.ok) { fecharPainel(); return avisar('Este lead não está mais aqui.', { erro: true }); }
  const topo = painel.hidden || rota !== painel.dataset.rota ? 0 : painel.scrollTop;
  if (animar && painel.hidden) voltarFoco = document.activeElement;
  painel.innerHTML = await r.text();
  painel.dataset.rota = rota; painel.hidden = false; painel.scrollTop = topo;
  prontificar(painel);
  if (animar) $('[data-fechar-painel]', painel)?.focus();
}
function fecharPainel() { if (painel.hidden) return; painel.hidden = true; painel.replaceChildren(); voltarFoco?.isConnected && voltarFoco.focus(); }

/* Salvamento automático */
async function salvarCampo(el) {
  const { salvar, campo, secao, metodo = 'PATCH' } = el.dataset;
  if (!el.reportValidity()) return;
  const valor = el.type === 'checkbox' ? el.checked : el.value;
  el.dataset.estado = 'salvando';
  try {
    const r = await api(metodo, salvar, secao ? { secao, campo, valor } : { [campo]: valor });
    el.dataset.estado = 'salvo'; setTimeout(() => delete el.dataset.estado, 1200);
    if (painel.contains(el) && !el.dataset.depois) mudouNaFicha = true;
    if (el.dataset.depois) depois(el.dataset.depois, r);
  } catch (e) {
    el.dataset.estado = 'erro';
    if (el.type === 'checkbox') el.checked = !el.checked;
    avisar(e.message, { erro: true });
  }
}
let mudouNaFicha = false;

function prontificar(raiz) {
  $$('canvas[data-aneis]', raiz).forEach(ligarAneis);
  $$('textarea.titulo', raiz).forEach((t) => { const f = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }; f(); t.addEventListener('input', f); });
}

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.salvar) return void salvarCampo(el);
  if (el.form?.matches('[data-filtros]')) el.form.requestSubmit();
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirProcura(); }
  if (e.key === 'Escape' && !$('dialog[open]')) { if ($('details.menu[open]')) $$('details.menu[open]').forEach((d) => { d.open = false; }); else { fecharPainel(); if (mudouNaFicha) { mudouNaFicha = false; recarregar(); } } }
  if (e.key === 'Enter' && e.target.matches('input[data-salvar]:not([type=checkbox]), textarea.titulo')) { e.preventDefault(); e.target.blur(); }
});
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (!f.dataset.api) return;
  e.preventDefault();
  const [metodo, rota] = f.dataset.api.split(' ');
  const corpo = Object.fromEntries([...new FormData(f)].filter(([, v]) => v !== ''));
  const b = $('button:not([type=button])', f);
  if (b) b.disabled = true;
  await tentar(async () => {
    const r = await api(metodo, rota, corpo);
    f.reset(); f.closest('dialog')?.close();
    await depois(f.dataset.depois, r);
  });
  if (b) b.disabled = false;
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('a,button,[data-acao]');
  $$('details.menu[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; });
  if (!el) { if (e.target instanceof HTMLDialogElement && e.target.open) e.target.close(); if (!painel.hidden && !painel.contains(e.target) && !e.target.closest('dialog,.avisos')) { fecharPainel(); if (mudouNaFicha) { mudouNaFicha = false; recarregar(); } } return; }
  const d = el.dataset;
  if ('externo' in d) {
    if (d.contato) { const [id, canal] = d.contato.split(':'); tentar(() => api('POST', `/api/leads/${id}/contato`, { canal })); }
    if (/^https?:/.test(el.href)) { e.preventDefault(); window.open(el.href, '_blank', 'noopener'); }
    return;
  }
  if (d.painel && !e.ctrlKey && !e.metaKey && e.button === 0) { e.preventDefault(); $('#procurar').close(); return void abrirPainel(d.painel); }
  if ('fecharPainel' in d) { fecharPainel(); if (mudouNaFicha) { mudouNaFicha = false; recarregar(); } return; }
  if (d.modal) return void $(d.modal).showModal();
  if ('fechar' in d) return void el.closest('dialog').close();
  if ('procurar' in d) return void abrirProcura();
  if ('imprimir' in d) return void window.print();
  if ('recarregar' in d) return void location.reload();
  if ('lateral' in d) { document.body.classList.toggle('menu-aberto'); return; }
  document.body.classList.remove('menu-aberto');
  if (d.acao) {
    e.preventDefault();
    if (d.confirma && !(await confirmar(d.confirma, d.detalhe, d.botao))) return;
    const [metodo, rota] = d.acao.split(' ');
    el.disabled = true;
    await tentar(async () => depois(d.depois, await api(metodo, rota, d.corpo ? JSON.parse(d.corpo) : undefined)));
    el.disabled = false;
  }
});

/* Procura rápida */
let espera, pedido = 0;
function abrirProcura() { const d = $('#procurar'); if (d.open) return; d.showModal(); $('input', d).select(); procurar(); }
async function procurar() {
  const meu = ++pedido;
  const r = await pedaco(`/procurar?q=${encodeURIComponent($('#procurar input').value)}`).catch(() => null);
  if (r && meu === pedido) $('.paleta-lista').innerHTML = await r.text();
}
$('#procurar input').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(procurar, 140); });
$('#procurar').addEventListener('keydown', (e) => {
  const itens = $$('.paleta-lista a'), i = itens.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); itens[Math.min(i + 1, itens.length - 1)]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? itens[i - 1] : $('#procurar input')).focus(); }
  if (e.key === 'Enter' && i < 0) { e.preventDefault(); itens[0]?.click(); }
});

/* O preenchimento dos botões nasce no ponto em que o mouse entrou e recolhe para onde saiu */
for (const tipo of ['pointerover', 'pointerout']) document.addEventListener(tipo, (e) => {
  const b = e.target.closest?.('.botao, .nav-item, .kpi');
  if (!b || b.contains(e.relatedTarget)) return;
  const r = b.getBoundingClientRect();
  b.style.setProperty('--x', `${e.clientX - r.left}px`); b.style.setProperty('--y', `${e.clientY - r.top}px`);
});

/* Dica dos gráficos */
const dica = Object.assign(document.createElement('div'), { className: 'dica', hidden: true });
document.body.append(dica);
document.addEventListener('pointermove', (e) => {
  const alvo = e.target.closest?.('[data-dica]');
  dica.hidden = !alvo;
  if (alvo) { dica.textContent = alvo.dataset.dica; dica.style.left = `${Math.min(innerWidth - 150, e.clientX + 12)}px`; dica.style.top = `${e.clientY - 36}px`; }
});

/* Abertura e troca de página */
const abertura = $('#abertura');
if (abertura && !('aberto' in document.documentElement.dataset)) {
  const parada = 'parado' in document.documentElement.dataset;
  setTimeout(() => { abertura.classList.add('sair'); setTimeout(() => abertura.remove(), 600); }, parada ? 300 : 1500);
} else abertura?.remove();
addEventListener('beforeunload', () => document.documentElement.setAttribute('data-trabalhando', ''));
addEventListener('pageshow', (e) => { if (e.persisted) document.documentElement.removeAttribute('data-trabalhando'); });
prontificar(document);
{ const n = $('.config > nav'), a = n && $('[aria-current]', n); if (a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; }

// O papel é branco: imprime sempre com as cores do tema claro.
let temaDaTela;
addEventListener('beforeprint', () => { temaDaTela = document.documentElement.dataset.tema; document.documentElement.dataset.tema = 'claro'; });
addEventListener('afterprint', () => { document.documentElement.dataset.tema = temaDaTela; });
