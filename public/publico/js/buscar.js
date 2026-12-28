import * as L from './leaflet.js';
import { api, avisar, tentar } from './app.js';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let mapa, camada, marcas = new Map();

function criarMapa() {
  mapa = L.map('mapa', { zoomControl: false, attributionControl: true }).setView([-15.8, -49.5], 4);
  mapa.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' }).addTo(mapa);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores do OpenStreetMap' }).addTo(mapa);
  camada = L.layerGroup().addTo(mapa);
  new ResizeObserver(() => mapa.invalidateSize()).observe($('#mapa'));
}
function pontos(enquadrar = true) {
  camada.clearLayers(); marcas = new Map();
  const b = $('[data-busca]');
  if (!b) return;
  const centro = [Number(b.dataset.lat), Number(b.dataset.lng)];
  const area = L.circle(centro, { radius: Number(b.dataset.raio), className: 'mapa-raio', interactive: false }).addTo(camada);
  for (const li of $$('.achado')) {
    if (!li.dataset.lat) continue; // a Receita Federal não informa o ponto no mapa
    const m = L.circleMarker([Number(li.dataset.lat), Number(li.dataset.lng)], { radius: 7, className: li.dataset.salvo === '1' ? 'mapa-ponto salvo' : 'mapa-ponto' }).addTo(camada);
    m.bindTooltip(Object.assign(document.createElement('span'), { textContent: li.dataset.nome }));
    m.on('click', () => { li.scrollIntoView({ block: 'center', behavior: 'smooth' }); destacar(li); });
    marcas.set(li.dataset.id, m);
  }
  if (enquadrar) mapa.fitBounds(area.getBounds(), { padding: [20, 20] });
  filtrar();
}
function destacar(li) { $$('.achado.foco').forEach((x) => x.classList.remove('foco')); li.classList.add('foco'); marcas.forEach((m, i) => m.getElement()?.classList.toggle('foco', i === li.dataset.id)); }

function filtrar() {
  const f = Object.fromEntries($$('[data-filtro]').map((x) => [x.dataset.filtro, x.checked]));
  for (const li of $$('.achado')) {
    const d = li.dataset;
    const ok = (!f['sem-site'] || d.site === '0') && ['telefone', 'telefone2', 'instagram', 'dono'].every((k) => !f[k] || d[k] === '1') && (!f.novos || d.salvo === '0');
    li.hidden = !ok;
    if (!ok) $('input', li).checked = false;
    const el = marcas.get(d.id)?.getElement(); if (el) el.style.display = ok ? '' : 'none';
  }
  contar();
}
const visiveis = () => $$('.achado:not([hidden])');
const marcados = () => $$('.achado input:checked').map((c) => Number(c.closest('.achado').dataset.id));
function contar() {
  const n = marcados().length, c = $('[data-contagem]'), b = $('[data-etiquetar-selecao]');
  if (!c) return;
  c.textContent = n ? `${n} ${n === 1 ? 'selecionado' : 'selecionados'}` : `${visiveis().length} leads, ${visiveis().filter((x) => x.dataset.lat).length} no mapa`;
  b.disabled = !n;
  const livres = visiveis().map((x) => $('input', x)).filter((x) => !x.disabled), t = $('[data-todos]');
  t.checked = livres.length > 0 && livres.every((x) => x.checked); t.indeterminate = n > 0 && !t.checked; t.disabled = !livres.length;
}
/** Troca a lista mantendo filtros, seleção e rolagem. */
function trocar(html) {
  const filtros = $$('[data-filtro]').map((x) => x.checked), sel = new Set(marcados()), foco = $('.achado.foco')?.dataset.id, lado = $('.busca-lado'), topo = lado.scrollTop;
  $('#resultados').innerHTML = html;
  $$('[data-filtro]').forEach((x, i) => { x.checked = filtros[i] ?? false; });
  $$('.achado').forEach((li) => { $('input', li).checked = sel.has(Number(li.dataset.id)); if (li.dataset.id === foco) li.classList.add('foco'); });
  lado.scrollTop = topo; pontos(false); acompanhar();
}
const atualizar = async () => trocar((await api('GET', `/api/buscas/${$('[data-busca]').dataset.busca}`)).html);
let relogio;
/** Enquanto o servidor completa os dados, a lista se renova; pausa se a pessoa estiver com um menu aberto. */
function acompanhar() {
  clearTimeout(relogio);
  if (!Number($('[data-busca]')?.dataset.pendentes)) return;
  relogio = setTimeout(async () => { if (document.activeElement?.matches('#resultados select')) return acompanhar(); await atualizar().catch(() => {}); }, 4000);
}
const etiquetar = (ids, valor) => tentar(async () => { const r = await api('POST', '/api/lote', { acao: 'etiqueta', ids, valor: Number(valor) }); avisar(r.aviso); $$('.achado input:checked').forEach((x) => { x.checked = false; }); await atualizar(); });

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'form-busca') return;
  e.preventDefault();
  const b = $('button', e.target); b.disabled = true; $('span', b).textContent = 'Procurando';
  $('#mapa-espera').hidden = false;
  await tentar(async () => {
    const r = await api('POST', '/api/busca', { ...Object.fromEntries([...new FormData(e.target)].filter(([k, v]) => v !== '' || k === 'site')), ...Object.fromEntries(['telefone', 'telefone2', 'instagram'].map((k) => [k, e.target.elements[k].checked])) });
    $('#resultados').innerHTML = r.html;
    history.pushState(null, '', `/buscar?busca=${r.id}`);
    pontos(); acompanhar();
    $('#resultados').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $('#mapa-espera').hidden = true; b.disabled = false; $('span', b).textContent = 'Buscar leads';
});
addEventListener('popstate', () => location.reload());
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-filtro]')) filtrar();
  if (e.target.matches('[data-todos]')) { visiveis().forEach((x) => { const i = $('input', x); if (!i.disabled) i.checked = e.target.checked; }); contar(); }
  if (e.target.matches('.achado input')) contar();
  if (e.target.matches('[data-etiquetar]') && e.target.value) { e.target.blur(); etiquetar([Number(e.target.dataset.etiquetar)], e.target.value); }
  if (e.target.matches('[data-etiquetar-selecao]') && e.target.value) { const ids = marcados(); e.target.blur(); etiquetar(ids, e.target.value); }
});
document.addEventListener('click', (e) => {
  const li = e.target.closest('.achado');
  if (li && !e.target.closest('a,button,input,select')) { destacar(li); if (li.dataset.lat) mapa.setView([Number(li.dataset.lat), Number(li.dataset.lng)], Math.max(mapa.getZoom(), 16)); }
});
criarMapa(); pontos(); acompanhar();
addEventListener('tela', () => { mapa.remove(); criarMapa(); pontos(); acompanhar(); });
