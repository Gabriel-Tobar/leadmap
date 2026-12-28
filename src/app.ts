import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { NUVEM, RAIZ } from './ambiente.ts';
import { carregarConfig } from './dados/config.ts';
import { ErroUsuario } from './integracoes/tipos.ts';
import { rotasApi } from './rotas/api.ts';
import { rotasPaginas } from './rotas/paginas.ts';
import { protegerHttp } from './seguranca/http.ts';
import { rotinaDiaria } from './servicos/copias.ts';
import { depoisDaResposta } from './servicos/depois.ts';
import { telaErro } from './telas/layout.ts';

export async function criarApp(): Promise<FastifyInstance> {
  const app = Fastify({ bodyLimit: 60 * 1024 * 1024, logger: false });
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 4096 }, (_req, corpo, pronto) => pronto(null, Object.fromEntries(new URLSearchParams(corpo as string))));
  protegerHttp(app);
  app.addHook('onRequest', async (req) => { if (!/^\/(publico\/|vivo|robots|favicon)/.test(req.url)) await carregarConfig(); });
  let conferido = '';
  app.addHook('onResponse', async (req) => {
    const hoje = new Date().toDateString();
    if (conferido === hoje || !req.headers.cookie || req.url.startsWith('/publico/')) return;
    conferido = hoje;
    depoisDaResposta(rotinaDiaria);
  });
  // Precisa vir antes das rotas: cada grupo herda o tratador que existe quando é registrado.
  app.setErrorHandler(async (e: Error & { statusCode?: number }, req, res) => {
    const daPessoa = e instanceof ErroUsuario || e instanceof ZodError || (e.statusCode ?? 500) < 500;
    if (!daPessoa) console.error(`${req.method} ${req.routeOptions.url}:`, e);
    const mensagem = daPessoa ? (e instanceof ZodError ? e.issues[0]?.message ?? 'Dado inválido.' : e.message) : 'Algo deu errado aqui. Tente de novo em instantes.';
    if (req.url.startsWith('/api/')) return res.code(daPessoa ? 400 : 500).type('application/json; charset=utf-8').send({ erro: mensagem });
    // Se o próprio banco caiu, a tela de erro completa também não monta.
    const tela = await telaErro(500, 'Algo quebrou aqui', 'Seus dados continuam guardados. Tente de novo em instantes.').catch(() => '<!doctype html><meta charset="utf-8"><title>Sem conexão</title><p>O sistema está sem conexão com o banco. Tente de novo em instantes.</p>');
    return res.code(daPessoa ? 400 : 500).type('text/html; charset=utf-8').send(tela);
  });
  // Na Vercel, a rede de distribuição entrega estes arquivos.
  if (!NUVEM) await app.register((await import('@fastify/static')).default, { root: path.join(RAIZ, 'public/publico'), prefix: '/publico/', cacheControl: false, setHeaders: (r) => { r.header('Cache-Control', 'no-cache'); } });
  await app.register(async (a) => rotasPaginas(a));
  await app.register(async (a) => rotasApi(a), { prefix: '/api' });
  app.setNotFoundHandler(async (req, res) => (req.url.startsWith('/api/')
    ? res.code(404).send({ erro: 'Rota não encontrada.' })
    : res.code(404).type('text/html; charset=utf-8').send(await telaErro(404, 'Você saiu do mapa', 'Esta página não existe ou mudou de lugar.'))));
  return app;
}
