// Roda antes de a página aparecer: a abertura só é mostrada uma vez por janela.
try {
  if (sessionStorage.getItem('aberto')) document.documentElement.dataset.aberto = '';
  sessionStorage.setItem('aberto', '1');
} catch { document.documentElement.dataset.aberto = ''; }
