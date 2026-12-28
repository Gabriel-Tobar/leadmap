import { api, avisar, depois, tentar } from './app.js';
const $$ = (s) => [...document.querySelectorAll(s)];
const marcados = () => $$('[data-marcar]:checked').map((c) => Number(c.value));
function atualizar() {
  const n = marcados().length, lote = document.querySelector('.lote');
  lote.hidden = !n;
  lote.querySelector('[data-lote-total]').textContent = `${n} ${n === 1 ? 'selecionado' : 'selecionados'}`;
  const t = document.querySelector('[data-marcar-todos]'); if (t) { t.checked = n > 0 && n === $$('[data-marcar]').length; t.indeterminate = n > 0 && !t.checked; }
}
const agir = (acao, valor) => tentar(async () => depois('recarregar', await api('POST', '/api/lote', { acao, ids: marcados(), ...(valor ? { valor: Number(valor) } : {}) })));
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-marcar-todos]')) $$('[data-marcar]').forEach((c) => { c.checked = e.target.checked; });
  if (e.target.matches('[data-marcar],[data-marcar-todos]')) atualizar();
  if (e.target.matches('[data-etiquetar]') && e.target.value) tentar(async () => depois('recarregar', await api('POST', '/api/lote', { acao: 'etiqueta', ids: [Number(e.target.dataset.etiquetar)], valor: Number(e.target.value) })));
  if (e.target.matches('select[data-lote]') && e.target.value) agir(e.target.dataset.lote, e.target.value);
});
document.addEventListener('click', (e) => { const b = e.target.closest('button[data-lote]'); if (b) agir(b.dataset.lote); });
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'form-csv') return;
  e.preventDefault();
  const f = e.target, bytes = await f.querySelector('input').files[0].arrayBuffer();
  let texto;
  // Planilhas salvas pelo Excel em português costumam vir em Windows-1252.
  try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { texto = new TextDecoder('windows-1252').decode(bytes); }
  if (texto.length > 5_000_000) return avisar('O arquivo é grande demais. Divida em partes de até 5 MB.', { erro: true });
  await tentar(async () => { const r = await api('POST', '/api/importar-csv', { texto }); f.closest('dialog').close(); depois('recarregar', r); });
});
