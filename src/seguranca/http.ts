import { AsyncLocalStorage } from 'node:async_hooks';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { NUVEM, PORTA } from '../ambiente.ts';
import { DURACAO, sessaoValida, tokenDe, tokenValido } from './acesso.ts';

const LOCAIS = new Set([`127.0.0.1:${PORTA}`, `localhost:${PORTA}`]);
const COOKIE = NUVEM ? '__Host-leadmap' : 'leadmap';
/** O que se vê sem entrar: a tela de acesso, os arquivos de aparência e o sinal de vida. */
const LIVRES = new Set(['/entrar', '/favicon.svg', '/vivo', '/robots.txt']);

const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https://tile.openstreetmap.org",
  "font-src 'self'", "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'",
].join('; ');

const atual = new AsyncLocalStorage<string>();
/** Código das alterações para a página que está sendo montada. */
export const tokenDaPagina = (): string => { const s = atual.getStore(); return s ? tokenDe(s) : ''; };
export const ipDe = (req: FastifyRequest): string => (NUVEM ? String(req.headers['x-real-ip'] ?? '') : '') || req.ip;

const lerCookie = (req: FastifyRequest) => req.headers.cookie?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
export const gravarCookie = (res: FastifyReply, sessao: string) =>
  res.header('Set-Cookie', `${COOKIE}=${sessao}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessao ? DURACAO : 0}${NUVEM ? '; Secure' : ''}`);
export const entrou = (req: FastifyRequest): boolean => sessaoValida(lerCookie(req));

export function protegerHttp(app: FastifyInstance): void {
  app.addHook('onRequest', async (req, res) => {
    const host = req.headers.host ?? '';
    // No computador, host desconhecido é outro site tentando se passar pelo sistema (DNS rebinding).
    if (!NUVEM && !LOCAIS.has(host)) return res.code(421).type('text/plain; charset=utf-8').send('Endereço não reconhecido.');
    const altera = req.method !== 'GET' && req.method !== 'HEAD', origem = req.headers.origin;
    const recusar = () => res.code(403).send({ erro: 'Sua janela ficou desatualizada. Recarregue a página e tente de novo.', recarregar: true });
    if (altera && origem && origem !== `${NUVEM ? 'https' : 'http'}://${host}`) return recusar();
    const caminho = req.url.split('?')[0]!;
    if (LIVRES.has(caminho) || caminho.startsWith('/publico/')) return;
    const sessao = lerCookie(req);
    if (!sessao || !sessaoValida(sessao)) {
      if (caminho.startsWith('/api/')) return res.code(401).send({ erro: 'Sua sessão terminou. Entre de novo.', entrar: true });
      return req.headers['x-parcial'] ? res.code(401).send('') : res.redirect('/entrar');
    }
    if (altera && !tokenValido(sessao, req.headers['x-leadmap'])) return recusar();
  });
  // Deixa a sessão ao alcance de quem monta a página, sem passar por cada função.
  app.addHook('preHandler', (req, _res, pronto) => { const s = lerCookie(req); if (s && sessaoValida(s)) atual.run(s, pronto); else pronto(); });
  app.addHook('onSend', async (_req, res) => {
    res.header('Content-Security-Policy', CSP);
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('X-Robots-Tag', 'noindex, nofollow');
    // O servidor de mapas do OpenStreetMap exige saber a origem; o caminho da página nunca é enviado.
    res.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.header('Cross-Origin-Opener-Policy', 'same-origin');
    res.header('Cross-Origin-Resource-Policy', 'same-origin');
    res.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (NUVEM) res.header('Strict-Transport-Security', 'max-age=63072000');
    if (!res.hasHeader('cache-control')) res.header('Cache-Control', 'no-store');
  });
}
