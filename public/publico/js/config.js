import { api, avisar, depois, tentar } from './app.js';
const LIMITES = { 'sistema.logo': [800, 400], 'banner.imagem': [1920, 900] };

/** Reduz a imagem no próprio computador antes de guardar; isso também descarta dados escondidos no arquivo. */
async function preparar(arquivo, alvo) {
  const [lw, lh] = LIMITES[alvo], img = await createImageBitmap(arquivo);
  const e = Math.min(1, lw / img.width, lh / img.height), c = document.createElement('canvas');
  c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return alvo === 'sistema.logo' ? c.toDataURL('image/png') : c.toDataURL('image/webp', 0.85);
}
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.imagem && el.files[0]) {
    const [secao, campo] = el.dataset.imagem.split('.');
    await tentar(async () => {
      const valor = await preparar(el.files[0], el.dataset.imagem).catch(() => { throw new Error('Não consegui ler esta imagem. Use PNG, JPG ou WebP.'); });
      depois('recarregar', await api('PATCH', '/api/config', { secao, campo, valor }));
    });
  }
  if ('importar' in el.dataset && el.files[0]) {
    const arquivo = el.files[0]; el.value = '';
    const d = document.querySelector('#confirmar');
    d.querySelector('h2').textContent = 'Trocar todos os dados?'; d.querySelector('p').textContent = `O conteúdo de ${arquivo.name} entra no lugar do que está no sistema.`; d.querySelector('[value=sim]').textContent = 'Importar';
    d.returnValue = ''; d.showModal();
    d.addEventListener('close', () => { if (d.returnValue === 'sim') tentar(async () => {
      let dados; try { dados = JSON.parse(await arquivo.text()); } catch { throw new Error('Este arquivo não é uma exportação do LeadMap.'); }
      const r = await api('POST', '/api/importar', dados); avisar(r.aviso); setTimeout(() => location.reload(), 900);
    }); }, { once: true });
  }
  if (el.closest('[data-menu]')) salvarMenu();
});
const salvarMenu = () => tentar(async () => depois('recarregar', await api('PATCH', '/api/menu', [...document.querySelectorAll('[data-menu] li')].map((li) => ({ id: li.dataset.id, nome: li.querySelector('input:not([type=checkbox])').value, visivel: li.querySelector('[type=checkbox]').checked })))));
document.addEventListener('click', (e) => {
  const li = e.target.closest('[data-menu] li');
  if (li && e.target.closest('[data-subir]') && li.previousElementSibling) { li.previousElementSibling.before(li); salvarMenu(); }
  if (li && e.target.closest('[data-descer]') && li.nextElementSibling) { li.nextElementSibling.after(li); salvarMenu(); }
});
let item = null;
document.addEventListener('dragstart', (e) => { item = e.target.closest?.('[data-menu] li') ?? null; item?.classList.add('arrastando'); });
document.addEventListener('dragover', (e) => { const li = item && e.target.closest?.('[data-menu] li'); if (!li || li === item) return; e.preventDefault(); const r = li.getBoundingClientRect(); li[e.clientY < r.top + r.height / 2 ? 'before' : 'after'](item); });
document.addEventListener('dragend', () => { if (item) { item.classList.remove('arrastando'); item = null; salvarMenu(); } });
