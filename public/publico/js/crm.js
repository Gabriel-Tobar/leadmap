import { api, avisar, recarregar } from './app.js';

let arrastado = null;
const depoisDe = (lista, y) => [...lista.querySelectorAll('.cartao:not(.arrastando)')].find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; }) ?? null;
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function contas() {
  document.querySelectorAll('.coluna').forEach((c) => {
    const cartoes = [...c.querySelectorAll('.cartao')], soma = cartoes.reduce((s, x) => s + Number(x.dataset.valor), 0);
    const total = c.querySelector('[data-total]'), limite = total.textContent.split('/')[1];
    total.textContent = limite ? `${cartoes.length}/${limite}` : cartoes.length;
    total.classList.toggle('alerta', !!limite && cartoes.length > Number(limite));
    c.querySelector('[data-soma]').textContent = soma ? reais(soma) : 'Sem valor';
  });
}
async function mover(cartao) {
  contas();
  try {
    await api('POST', `/api/leads/${cartao.dataset.lead}/mover`, { coluna_id: Number(cartao.closest('.coluna').dataset.coluna), antes_de: Number(cartao.nextElementSibling?.dataset.lead) || null });
  } catch (e) { avisar(e.message, { erro: true }); recarregar(); }
}

document.addEventListener('dragstart', (e) => {
  const c = e.target.closest?.('.cartao');
  if (!c) return;
  arrastado = c; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.lead);
  requestAnimationFrame(() => c.classList.add('arrastando'));
});
document.addEventListener('dragover', (e) => {
  const col = arrastado && e.target.closest?.('.coluna');
  if (!col) return;
  e.preventDefault();
  document.querySelectorAll('.coluna.alvo').forEach((x) => x !== col && x.classList.remove('alvo'));
  col.classList.add('alvo');
  const lista = col.querySelector('.cartoes'), antes = depoisDe(lista, e.clientY);
  if (arrastado.nextElementSibling !== antes || arrastado.parentElement !== lista) lista.insertBefore(arrastado, antes);
  const quadro = col.closest('.quadro'), q = quadro.getBoundingClientRect();
  if (e.clientX > q.right - 60) quadro.scrollLeft += 14; else if (e.clientX < q.left + 60) quadro.scrollLeft -= 14;
});
document.addEventListener('drop', (e) => { if (arrastado) { e.preventDefault(); mover(arrastado); arrastado.dataset.solto = '1'; } });
document.addEventListener('dragend', () => {
  if (!arrastado) return;
  arrastado.classList.remove('arrastando');
  document.querySelectorAll('.coluna.alvo').forEach((x) => x.classList.remove('alvo'));
  if (!arrastado.dataset.solto) recarregar(); else delete arrastado.dataset.solto;
  arrastado = null;
});
// Pelo teclado: Alt + setas move o cartão em foco.
document.addEventListener('keydown', (e) => {
  const c = e.altKey && document.activeElement?.closest?.('.cartao');
  if (!c || !e.key.startsWith('Arrow')) return;
  e.preventDefault();
  const col = c.closest('.coluna');
  if (e.key === 'ArrowUp' && c.previousElementSibling) c.previousElementSibling.before(c);
  else if (e.key === 'ArrowDown' && c.nextElementSibling) c.nextElementSibling.after(c);
  else {
    const viz = e.key === 'ArrowRight' ? col.nextElementSibling : e.key === 'ArrowLeft' ? col.previousElementSibling : null;
    if (!viz?.matches('.coluna')) return;
    viz.querySelector('.cartoes').prepend(c);
  }
  c.querySelector('a').focus(); mover(c);
});

let filtro = '';
const filtrar = () => document.querySelectorAll('[data-texto]').forEach((x) => { x.hidden = !!filtro && !filtro.split(/\s+/).every((p) => x.dataset.texto.includes(p)); });
document.addEventListener('input', (e) => { if (e.target.matches('[data-filtrar]')) { filtro = e.target.value.toLowerCase().trim(); filtrar(); } });
addEventListener('tela', () => { const c = document.querySelector('[data-filtrar]'); if (c) c.value = filtro; filtrar(); });
