import { ligarAneis } from './aneis.js';
document.querySelectorAll('canvas[data-aneis]').forEach(ligarAneis);
const b = document.querySelector('[data-ver]'), senha = document.querySelector('[name=senha]');
b.addEventListener('click', () => { const ver = senha.type === 'password'; senha.type = ver ? 'text' : 'password'; b.setAttribute('aria-pressed', ver); b.setAttribute('aria-label', ver ? 'Esconder senha' : 'Mostrar senha'); });
document.querySelector('form').addEventListener('submit', (e) => { const x = e.target.querySelector('.principal'); x.disabled = true; x.textContent = 'Entrando'; });
addEventListener('pageshow', () => { const x = document.querySelector('.principal'); x.disabled = false; x.textContent = 'Entrar'; });
