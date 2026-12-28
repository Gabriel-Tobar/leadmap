import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { registrar, registrarContato } from '../dados/atividades.ts';
import { rodar, transacao, um } from '../dados/banco.ts';
import { config, salvarConfig, salvarMenu } from '../dados/config.ts';
import { acharDuplicado, atualizarLead, conferirLead, criarLead, criarLeads, etiquetarLeads, excluirLeads, leadsConhecidos, listarColunas, moverLeads, restaurarLeads, tirarEtiqueta, type Lead, type NovoLead } from '../dados/leads.ts';
import { consultarCnpj } from '../integracoes/cnpj.ts';
import { buscarFoursquare } from '../integracoes/foursquare.ts';
import { buscarGoogle } from '../integracoes/google.ts';
import { emailsDoDominio } from '../integracoes/hunter.ts';
import { buscarHere, buscarSerp, buscarTomtom } from '../integracoes/mapas.ts';
import { localizar } from '../integracoes/osm.ts';
import { testarReceita } from '../integracoes/receita.ts';
import { ErroUsuario } from '../integracoes/tipos.ts';
import { enviarWebhook } from '../integracoes/webhook.ts';
import { FONTES, novaBusca, obterBusca } from '../servicos/busca.ts';
import { completarDepois, completarLead } from '../servicos/completar.ts';
import { apagarTudo, copiarBanco, importarTudo, restaurarCopia } from '../servicos/copias.ts';
import { colunaDoCsv, lerCsv } from '../servicos/csv.ts';
import { carregarExemplos, removerExemplos } from '../servicos/exemplos.ts';
import { resultados } from '../telas/buscar.ts';

const CORES = ['#3b57a6', '#4f9470', '#b98a3c', '#a8524f', '#6a5aa8', '#4c8590', '#a05f86', '#5b6785'];
const agora = () => new Date().toISOString();
const id = z.coerce.number().int().positive().max(2147483647);
const nome = (max: number) => z.string().trim().min(1, 'O nome não pode ficar vazio.').max(max);
const cor = z.string().regex(/^#[0-9a-f]{6}$/i);
const prazo = z.string().regex(/^(\d{4}-\d\d-\d\d(T\d\d:\d\d)?)?$/, 'Data inválida.').nullish().transform((v) => v || null);
const existe = async (mudou: Promise<number>) => { if (!await mudou) throw new ErroUsuario('Este item não existe mais.'); };

export function rotasApi(app: FastifyInstance): void {
  type P = { Params: { id: string; outro: string } };

  /* Leads */
  app.post('/leads', async (req) => {
    const b = z.looseObject({ coluna_id: id.optional() }).parse(req.body);
    const { coluna_id, ...dados } = b;
    const novo = await criarLead(dados as unknown as NovoLead, { colunaId: coluna_id });
    return { id: novo, aviso: 'Lead criado' };
  });
  app.patch<P>('/leads/:id', async (req) => { await atualizarLead(id.parse(req.params.id), z.record(z.string(), z.unknown()).parse(req.body)); return {}; });
  app.post<P>('/leads/:id/mover', async (req) => {
    const b = z.object({ coluna_id: id, antes_de: id.nullish() }).parse(req.body);
    await moverLeads([id.parse(req.params.id)], b.coluna_id, b.antes_de ?? null);
    return {};
  });
  app.post<P>('/leads/:id/completar', async (req) => {
    const r = await completarLead(id.parse(req.params.id), true);
    return { aviso: r.novos.length ? `Encontrei: ${r.novos.join(', ')}` : r.avisos.length ? r.avisos.join(' ') : 'Não achei nada além do que já está na ficha' };
  });
  app.post<P>('/leads/:id/contato', async (req) => { await registrarContato(id.parse(req.params.id), z.object({ canal: z.enum(['whatsapp', 'email', 'ligacao']) }).parse(req.body).canal); return {}; });
  app.post<P>('/leads/:id/notas', async (req) => { await registrar('nota', z.object({ texto: nome(2000) }).parse(req.body).texto, id.parse(req.params.id)); return {}; });
  app.patch<P>('/leads/:id/etiquetas/:outro', async (req) => { const l = id.parse(req.params.id), e = id.parse(req.params.outro); await (z.object({ ligar: z.boolean() }).parse(req.body).ligar ? etiquetarLeads([l], e) : tirarEtiqueta(l, e)); return {}; });
  app.post('/lote', async (req) => {
    const b = z.object({ acao: z.enum(['excluir', 'restaurar', 'mover', 'etiqueta', 'completar']), ids: z.array(id).min(1).max(5000), valor: id.optional() }).parse(req.body);
    const n = `${b.ids.length} ${b.ids.length === 1 ? 'lead' : 'leads'}`;
    if (b.acao === 'excluir') { await excluirLeads(b.ids); return { aviso: `${n} para a lixeira`, desfazer: { acao: 'restaurar', ids: b.ids } }; }
    if (b.acao === 'restaurar') { await restaurarLeads(b.ids); return { aviso: `${n} de volta` }; }
    if (b.acao === 'completar') { await completarDepois(b.ids, true); return { aviso: `Completando ${n}. Os dados aparecem aos poucos.` }; }
    if (!b.valor) throw new ErroUsuario('Escolha uma opção.');
    await (b.acao === 'mover' ? moverLeads(b.ids, b.valor) : etiquetarLeads(b.ids, b.valor));
    return { aviso: `${n} ${b.acao === 'mover' ? 'na nova etapa' : 'com a etiqueta e no CRM'}` };
  });
  app.post('/importar-csv', async (req) => {
    const [titulos, ...linhas] = lerCsv(z.object({ texto: z.string().max(5_000_000) }).parse(req.body).texto);
    const colunas = (titulos ?? []).map(colunaDoCsv);
    if (!colunas.includes('nome')) throw new ErroUsuario('Não achei a coluna Nome na primeira linha da planilha.');
    let repetidos = 0, invalidos = 0;
    const base = await leadsConhecidos(), novos: Parameters<typeof criarLeads>[0] = [];
    for (const linha of linhas) {
      const dados = Object.fromEntries(colunas.flatMap((c, i) => (c && linha[i]?.trim() ? [[c, linha[i]!.trim()]] : []))) as unknown as NovoLead;
      try {
        if (!dados.nome) { invalidos++; continue; }
        if (acharDuplicado(dados as Parameters<typeof acharDuplicado>[0], undefined, null, base)) { repetidos++; continue; }
        base.push(conferirLead(dados) as unknown as Lead);
        novos.push({ dados, origem: 'csv' });
      } catch (e) { if (!(e instanceof z.ZodError)) throw e; invalidos++; }
    }
    const criados = novos.length;
    await transacao(async () => { await criarLeads(novos); if (criados) await registrar('criado', `${criados} leads importados de uma planilha`); });
    return { aviso: [`${criados} importados`, repetidos && `${repetidos} já existiam`, invalidos && `${invalidos} com dados inválidos`].filter(Boolean).join(', ') };
  });

  /* Funil, etiquetas e campos */
  app.post('/colunas', async (req) => {
    const b = z.object({ nome: nome(40) }).parse(req.body);
    const todas = await listarColunas();
    await rodar('INSERT INTO colunas (nome, cor, posicao) VALUES (?,?,?)', b.nome, CORES[todas.length % CORES.length], todas.length);
    return { aviso: 'Coluna criada' };
  });
  app.patch<P>('/colunas/:id', async (req) => {
    const b = z.strictObject({ nome: nome(40), cor, tipo: z.enum(['aberto', 'ganho', 'perdido']), limite: z.preprocess((v) => (v === '' ? null : v), z.coerce.number().int().positive().max(9999).nullable().catch(null)) }).partial().parse(req.body);
    const c = id.parse(req.params.id);
    await transacao(async () => {
      for (const [k, v] of Object.entries(b)) if (k in (req.body as object)) await existe(rodar(`UPDATE colunas SET ${k} = ? WHERE id = ?`, v, c));
      if (b.tipo) await rodar(b.tipo === 'aberto' ? 'UPDATE leads SET fechado_em = NULL WHERE coluna_id = ?' : 'UPDATE leads SET fechado_em = coalesce(fechado_em, movido_em) WHERE coluna_id = ?', c);
    });
    return {};
  });
  app.post<P>('/colunas/:id/mover', async (req) => {
    const para = z.object({ para: z.number().int().min(0) }).parse(req.body).para;
    const ids = (await listarColunas()).map((c) => c.id), c = id.parse(req.params.id);
    if (!ids.includes(c)) throw new ErroUsuario('Esta coluna não existe mais.');
    ids.splice(ids.indexOf(c), 1);
    ids.splice(para, 0, c);
    await rodar('UPDATE colunas c SET posicao = x.p - 1 FROM unnest(?::int[]) WITH ORDINALITY AS x(id, p) WHERE c.id = x.id', ids);
    return {};
  });
  app.delete<P>('/colunas/:id', async (req) => {
    const c = id.parse(req.params.id), destino = (await listarColunas()).find((x) => x.id !== c);
    if (!destino) throw new ErroUsuario('O funil precisa de pelo menos uma coluna.');
    await transacao(async () => {
      await rodar('UPDATE leads SET coluna_id = ?, movido_em = ?, fechado_em = ? WHERE coluna_id = ?', destino.id, agora(), destino.tipo === 'aberto' ? null : agora(), c);
      await existe(rodar('DELETE FROM colunas WHERE id = ?', c));
    });
    return { aviso: `Coluna excluída. Leads em ${destino.nome}` };
  });
  app.post('/etiquetas', async (req) => {
    const b = z.object({ nome: nome(30), lead_id: id.optional(), coluna_id: id.nullish() }).parse(req.body);
    const total = (await um<{ n: number }>('SELECT count(*) AS n FROM etiquetas'))!.n;
    await rodar('INSERT INTO etiquetas (nome, cor, coluna_id) VALUES (?,?,?) ON CONFLICT DO NOTHING', b.nome, CORES[total % CORES.length], b.coluna_id ?? null);
    if (b.lead_id) await etiquetarLeads([b.lead_id], (await um<{ id: number }>('SELECT id FROM etiquetas WHERE lower(nome) = lower(?)', b.nome))!.id);
    return {};
  });
  app.patch<P>('/etiquetas/:id', async (req) => {
    const b = z.strictObject({ nome: nome(30), cor, coluna_id: z.preprocess((v) => (v === '' ? null : v), id.nullable()) }).partial().parse(req.body);
    for (const [k, v] of Object.entries(b)) {
      if (!(k in (req.body as object))) continue;
      try { await existe(rodar(`UPDATE etiquetas SET ${k} = ? WHERE id = ?`, v, id.parse(req.params.id))); }
      catch (e) { throw (e as { code?: string }).code === '23505' ? new ErroUsuario('Já existe uma etiqueta com esse nome.') : e; }
    }
    return {};
  });
  app.delete<P>('/etiquetas/:id', async (req) => { await rodar('DELETE FROM etiquetas WHERE id = ?', id.parse(req.params.id)); return { aviso: 'Etiqueta excluída' }; });
  const opcoes = z.string().max(1000).transform((s) => JSON.stringify([...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))]));
  app.post('/campos', async (req) => {
    const b = z.object({ nome: nome(40), tipo: z.enum(['texto', 'numero', 'data', 'lista', 'sim_nao']), opcoes: opcoes.optional() }).parse(req.body);
    if (b.tipo === 'lista' && (b.opcoes ?? '[]') === '[]') throw new ErroUsuario('Escreva as opções da lista, separadas por vírgula.');
    await rodar('INSERT INTO campos (nome, tipo, opcoes, posicao) VALUES (?,?,?,(SELECT count(*) FROM campos))', b.nome, b.tipo, b.opcoes ?? '[]');
    return { aviso: 'Campo criado' };
  });
  app.patch<P>('/campos/:id', async (req) => {
    const b = z.strictObject({ nome: nome(40), opcoes }).partial().parse(req.body);
    for (const [k, v] of Object.entries(b)) await existe(rodar(`UPDATE campos SET ${k} = ? WHERE id = ?`, v, id.parse(req.params.id)));
    return {};
  });
  app.delete<P>('/campos/:id', async (req) => { await rodar('DELETE FROM campos WHERE id = ?', id.parse(req.params.id)); return { aviso: 'Campo excluído' }; });

  /* Tarefas */
  app.post('/tarefas', async (req) => {
    const b = z.object({ titulo: nome(200), tipo: z.enum(['tarefa', 'ligacao', 'mensagem', 'reuniao', 'proposta']), vence_em: prazo, lead_id: id.nullish() }).parse(req.body);
    await rodar('INSERT INTO tarefas (lead_id, titulo, tipo, vence_em, criado_em) VALUES (?,?,?,?,?)', b.lead_id ?? null, b.titulo, b.tipo, b.vence_em, agora());
    return { aviso: 'Tarefa criada' };
  });
  app.patch<P>('/tarefas/:id', async (req) => {
    const b = z.strictObject({ titulo: nome(200).optional(), vence_em: prazo, concluida: z.boolean().optional() }).parse(req.body);
    const t = id.parse(req.params.id);
    if (b.titulo) await existe(rodar('UPDATE tarefas SET titulo = ? WHERE id = ?', b.titulo, t));
    if ('vence_em' in (req.body as object)) await existe(rodar('UPDATE tarefas SET vence_em = ? WHERE id = ?', b.vence_em, t));
    if (b.concluida !== undefined) {
      await existe(rodar('UPDATE tarefas SET concluida_em = ? WHERE id = ?', b.concluida ? agora() : null, t));
      const x = (await um<{ titulo: string; lead_id: number | null }>('SELECT titulo, lead_id FROM tarefas WHERE id = ?', t))!;
      if (b.concluida) await registrar('tarefa', `Concluiu: ${x.titulo}`, x.lead_id);
    }
    return {};
  });
  app.delete<P>('/tarefas/:id', async (req) => { await rodar('DELETE FROM tarefas WHERE id = ?', id.parse(req.params.id)); return { aviso: 'Tarefa excluída' }; });

  /* Busca */
  app.post('/busca', async (req) => {
    const b = z.object({
      termo: z.string().trim().min(3, 'Escreva pelo menos três letras no nicho.').max(80), local: z.string().trim().min(2, 'Informe a cidade.').max(120), raio: z.coerce.number().min(500).max(50000), fonte: z.enum(['todas', ...FONTES]),
      dono: z.string().trim().max(80).default(''), quantidade: z.coerce.number({ error: 'Informe a quantidade de leads.' }).int().min(1).max(300, 'O máximo é 300 leads por busca.'), site: z.enum(['', 'sem', 'com']),
      telefone: z.boolean(), telefone2: z.boolean(), instagram: z.boolean(), etiqueta_id: id.optional(),
    }).parse(req.body);
    const r = await novaBusca(b);
    return { id: r.id, html: (await resultados((await obterBusca(r.id))!, r.avisos)).texto };
  });
  app.get<P>('/buscas/:id', async (req) => {
    const b = await obterBusca(id.parse(req.params.id));
    if (!b) throw new ErroUsuario('Esta busca expirou. Faça de novo.');
    return { html: (await resultados(b)).texto };
  });
  app.patch<P>('/buscas/:id', async (req) => { await rodar('UPDATE buscas SET fixada = ? WHERE id = ?', z.object({ fixada: z.boolean() }).parse(req.body).fixada ? 1 : 0, id.parse(req.params.id)); return {}; });
  app.delete<P>('/buscas/:id', async (req) => { await rodar('DELETE FROM buscas WHERE id = ?', id.parse(req.params.id)); return { aviso: 'Busca excluída' }; });
  app.post('/cnpj', async (req) => {
    const { dados, situacao } = await consultarCnpj(z.object({ cnpj: z.string().max(20) }).parse(req.body).cnpj);
    const repetido = acharDuplicado(dados, 'cnpj', dados.cnpj, await leadsConhecidos());
    if (repetido) return { id: repetido.id, aviso: 'Esta empresa já está no seu CRM' };
    return { id: await criarLead(dados, { origem: 'cnpj', origemId: dados.cnpj }), aviso: `Empresa salva. Situação na Receita: ${situacao.toLowerCase() || 'não informada'}` };
  });

  /* Sistema */
  app.patch('/config', async (req) => {
    const b = z.object({ secao: z.string(), campo: z.string(), valor: z.unknown() }).parse(req.body);
    await salvarConfig(b.secao, b.campo, b.valor);
    return {};
  });
  app.patch('/menu', async (req) => { await salvarMenu(req.body); return {}; });
  app.post<P>('/integracoes/:id/testar', async (req) => {
    const i = config().integracoes, sp = { lat: -23.5505, lng: -46.6333, nome: 'São Paulo' };
    const testes: Record<string, () => Promise<unknown>> = {
      receita: testarReceita, serpapi: () => buscarSerp(i.serpapi, 'padaria', sp, 2000, 1), here: () => buscarHere(i.here, 'padaria', sp, 2000, 1), tomtom: () => buscarTomtom(i.tomtom, 'padaria', sp, 2000, 1),
      osm: () => localizar('São Paulo, SP'), google: () => buscarGoogle(i.google, 'padaria', sp, 2000, 1), foursquare: () => buscarFoursquare(i.foursquare, 'padaria', sp, 2000, 1),
      cnpj: () => consultarCnpj('00000000000191'), hunter: () => emailsDoDominio(i.hunter, 'hunter.io'), webhook: () => enviarWebhook('teste', { mensagem: 'Teste do LeadMap' }),
    };
    const t = Object.hasOwn(testes, req.params.id) ? testes[req.params.id] : undefined;
    if (!t) throw new ErroUsuario('Integração desconhecida.');
    try { await t(); } catch (e) { throw new ErroUsuario((e as Error).message === 'fetch failed' ? 'Não consegui falar com esse endereço.' : (e as Error).message); }
    return { aviso: 'Funcionando' };
  });
  app.post('/copias', async () => { await copiarBanco('Feita por você'); return { aviso: 'Cópia criada' }; });
  app.post<P>('/copias/:id/restaurar', async (req) => { await restaurarCopia(id.parse(req.params.id)); return { aviso: 'Cópia restaurada' }; });
  app.post('/importar', async (req) => {
    try { await importarTudo(req.body); } catch (e) { throw new ErroUsuario(`Nada foi alterado. ${(e as Error).message}`); }
    return { aviso: 'Dados importados' };
  });
  app.post('/exemplos', async () => { await carregarExemplos(); return { aviso: 'Exemplos carregados' }; });
  app.delete('/exemplos', async () => { await removerExemplos(); return { aviso: 'Exemplos removidos' }; });
  app.post('/apagar', async () => { await apagarTudo(); return { aviso: 'Leads apagados' }; });
}
