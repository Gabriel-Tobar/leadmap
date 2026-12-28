import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { filtrarLeads, listarCampos, obterLead, ORIGENS, type FiltroLeads } from '../dados/leads.ts';
import { obterBusca } from '../servicos/busca.ts';
import { exportarTudo } from '../servicos/copias.ts';
import { escreverCsv } from '../servicos/csv.ts';
import { linkWhatsapp, reais } from '../servicos/formatos.ts';
import { conferirAcesso, limparTentativas, novaSessao, podeTentar } from '../seguranca/acesso.ts';
import { entrou, gravarCookie, ipDe } from '../seguranca/http.ts';
import { telaEntrar } from '../telas/entrar.ts';
import { telaBuscar } from '../telas/buscar.ts';
import { telaConfiguracoes } from '../telas/configuracoes.ts';
import { telaCrm } from '../telas/crm.ts';
import { FAVICON, html } from '../telas/html.ts';
import { telaInicio } from '../telas/inicio.ts';
import { telaErro } from '../telas/layout.ts';
import { ficha, telaLead, telaLeads } from '../telas/leads.ts';
import { telaIntegracoes } from '../telas/integracoes.ts';
import { telaRelatorios } from '../telas/relatorios.ts';
import { telaTarefas } from '../telas/tarefas.ts';
import { pontos } from '../telas/pecas.ts';

type Consulta = Record<string, string | undefined>;
/** Parâmetro repetido na URL chega como lista; aqui só vale texto. */
const consulta = (q: unknown): Consulta => Object.fromEntries(Object.entries(q as object).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, (v as string).slice(0, 200)]));

export function rotasPaginas(app: FastifyInstance): void {
  app.addHook('onRequest', async (_req, res) => { res.type('text/html; charset=utf-8'); });
  app.get('/entrar', async (req, res) => (entrou(req) ? res.redirect('/') : telaEntrar()));
  app.post('/entrar', async (req, res) => {
    const b = z.object({ email: z.string().max(200), senha: z.string().max(200) }).safeParse(req.body), ip = ipDe(req);
    if (!b.success) return res.code(400).send(telaEntrar('Preencha o e-mail e a senha.'));
    if (!await podeTentar(ip)) return res.code(429).send(telaEntrar('Muitas tentativas. Espere 15 minutos e tente de novo.'));
    if (!await conferirAcesso(b.data.email, b.data.senha)) return res.code(401).send(telaEntrar('E-mail ou senha incorretos.'));
    await limparTentativas(ip);
    return gravarCookie(res, novaSessao()).redirect('/', 303);
  });
  app.post('/sair', async (_req, res) => gravarCookie(res, '').type('application/json; charset=utf-8').send({}));
  app.get('/', async () => telaInicio());
  app.get('/buscar', async (req) => {
    const id = Number(consulta(req.query).busca);
    return telaBuscar(id ? await obterBusca(id) : null);
  });
  app.get('/crm', async (req) => telaCrm(consulta(req.query).ver ?? 'quadro'));
  app.get('/leads', async (req) => telaLeads(consulta(req.query) as FiltroLeads));
  app.get<{ Params: { id: string } }>('/leads/:id', async (req, res) => {
    const l = await obterLead(Number(req.params.id));
    return l ? telaLead(l) : res.code(404).send(await telaErro(404, 'Este lead não está mais aqui', 'Ele pode ter sido excluído. Leads excluídos somem de vez depois de 30 dias.'));
  });
  app.get<{ Params: { id: string } }>('/leads/:id/painel', async (req, res) => {
    const l = await obterLead(Number(req.params.id));
    return l ? (await ficha(l, true)).texto : res.code(404).send('');
  });
  app.get('/procurar', async (req) => {
    const q = consulta(req.query).q ?? '';
    const leads = (await filtrarLeads({ q })).slice(0, 8);
    return html`${leads.map((l) => html`<a role="option" href="/leads/${l.id}" data-painel="/leads/${l.id}/painel">${pontos(l.pontos)}<span><b>${l.nome}</b><small>${[l.categoria, l.cidade, l.coluna.nome].filter(Boolean).join(', ')}</small></span></a>`)}${leads.length ? '' : html`<p class="quieto">Nenhum lead encontrado.</p>`}`.texto;
  });
  app.get('/tarefas', async () => telaTarefas());
  app.get('/relatorios', async (req) => telaRelatorios(consulta(req.query)));
  app.get('/integracoes', async () => telaIntegracoes());
  app.get('/configuracoes', async (req) => telaConfiguracoes(consulta(req.query).secao ?? 'aparencia'));

  app.get('/favicon.svg', async (_req, res) => res.type('image/svg+xml').header('Cache-Control', 'max-age=86400').send(FAVICON));
  app.get('/robots.txt', async (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
  app.get('/vivo', async (_req, res) => res.type('text/plain').send('leadmap'));
  app.get('/exportar.json', async (_req, res) => res.type('application/json; charset=utf-8')
    .header('Content-Disposition', `attachment; filename="leadmap-${new Date().toISOString().slice(0, 10)}.json"`).send(JSON.stringify(await exportarTudo())));
  app.get('/leads/exportar.csv', async (req, res) => {
    const campos = await listarCampos();
    const linhas = (await filtrarLeads(consulta(req.query) as FiltroLeads)).map((l) => [l.nome, l.contato, l.telefone, l.telefone2, l.whatsapp, linkWhatsapp(l), l.email, l.site, l.instagram, l.categoria, l.cnpj, l.razao_social, l.endereco, l.bairro, l.cidade, l.uf, l.cep, l.no_crm ? l.coluna.nome : 'Fora do CRM', reais(l.valor), l.pontos, l.etiquetas.map((e) => e.nome).join(', '), ORIGENS[l.origem] ?? l.origem, l.criado_em.slice(0, 10), l.observacoes, ...campos.map((c) => l.extras[c.id] ?? '')]);
    return res.type('text/csv; charset=utf-8').header('Content-Disposition', 'attachment; filename="leads.csv"')
      .send(escreverCsv([['Nome', 'Dono', 'Telefone', 'Segundo telefone', 'WhatsApp', 'Link do WhatsApp', 'E-mail', 'Site', 'Instagram', 'Segmento', 'CNPJ', 'Razão social', 'Endereço', 'Bairro', 'Cidade', 'UF', 'CEP', 'Etapa', 'Valor', 'Pontos', 'Etiquetas', 'Fonte', 'Entrou em', 'Observações', ...campos.map((c) => c.nome)], ...linhas]));
  });
}
