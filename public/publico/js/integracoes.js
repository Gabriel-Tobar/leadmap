import { api, avisar } from './app.js';
async function testar(id) {
  const c = document.querySelector(`[data-integracao="${id}"]`), e = c.querySelector('[data-estado-api]');
  e.className = 'estado testando'; e.textContent = 'Testando';
  const t = performance.now();
  try {
    await api('POST', `/api/integracoes/${id}/testar`);
    e.className = 'estado ativo'; e.textContent = `Funcionando, ${((performance.now() - t) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`; e.title = '';
    return true;
  } catch (x) { e.className = 'estado falha'; e.textContent = x.message; return false; }
}
document.addEventListener('click', async (ev) => {
  const um = ev.target.closest('[data-testar]'), todas = ev.target.closest('[data-testar-todas]');
  if (um) { um.disabled = true; await testar(um.dataset.testar); um.disabled = false; }
  if (todas) {
    todas.disabled = true;
    const r = await Promise.all([...document.querySelectorAll('[data-integracao]')].map((c) => testar(c.dataset.integracao)));
    const ok = r.filter(Boolean).length;
    avisar(ok === r.length ? `As ${ok} conexões ativas estão funcionando` : `${ok} de ${r.length} conexões funcionando`, { erro: ok < r.length });
    todas.disabled = false;
  }
});
