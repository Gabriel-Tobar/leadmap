import { config } from '../dados/config.ts';
import { html, icone, simbolo } from './html.ts';
import { variaveisDaMarca } from './layout.ts';

/** Única tela que aparece sem sessão. Não diz se o errado foi o e-mail ou a senha. */
export function telaEntrar(erro = ''): string {
  const s = config().sistema;
  return `<!doctype html>${html`<html lang="pt-BR" data-tema="${s.tema}" style="${variaveisDaMarca(s.cor)}" ${s.animacoes ? '' : html`data-parado`}>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="${s.tema === 'claro' ? 'light' : 'dark'}">
<title>Entrar · ${s.nome}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/publico/css/app.css"><script type="module" src="/publico/js/entrar.js"></script></head>
<body class="entrar"><canvas data-aneis aria-hidden="true"></canvas><main class="cartela">
  <div class="marca">${s.logo ? html`<img src="${s.logo}" alt="${s.nome}">` : html`${simbolo()}<span style="--letras:${Math.max(7, s.nome.length)}">${s.nome}</span>`}</div>
  <form method="post" action="/entrar"><h1>Entrar</h1>
    ${erro ? html`<p class="entrar-erro" role="alert">${erro}</p>` : ''}
    <label class="campo">E-mail<input name="email" type="email" autocomplete="username" required maxlength="200" autofocus></label>
    <label class="campo">Senha<span class="senha"><input name="senha" type="password" autocomplete="current-password" required maxlength="200"><button type="button" class="botao-icone" data-ver aria-label="Mostrar senha" aria-pressed="false">${icone('eye')}</button></span></label>
    <button class="botao principal">Entrar</button></form>
</main></body></html>`}`;
}
