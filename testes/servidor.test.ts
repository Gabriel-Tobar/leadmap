import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scryptSync } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';

const PORTA = 4797, U = `http://127.0.0.1:${PORTA}`;
const EMAIL = 'pessoa@teste.example', SENHA = 'senha-de-teste', SAL = 'ab'.repeat(16);
const ACESSO = `${SAL}:${scryptSync(`${EMAIL}\0${SENHA}`, Buffer.from(SAL, 'hex'), 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 27 }).toString('hex')}`;
let p: ChildProcess, token = '', cookie = '';
const abrir = (r: string, o: RequestInit = {}) => fetch(U + r, { redirect: 'manual', ...o, headers: { Cookie: cookie, ...(o.headers as object) } });
const entrar = (email: string, senha: string) => fetch(`${U}/entrar`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ email, senha }) });
const api = async (metodo: string, rota: string, corpo?: unknown, cab: Record<string, string> = { 'X-LeadMap': token, Cookie: cookie }) => {
  const r = await fetch(U + rota, { method: metodo, headers: { ...cab, ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { status: r.status, j: await r.json() as Record<string, any> };
};
const pagina = async (r: string) => (await abrir(r)).text();

before(async () => {
  p = spawn(process.execPath, ['src/server.ts'], { env: { ...process.env, LEADMAP_CHAVE: 'ab'.repeat(32), LEADMAP_ACESSO: ACESSO, LEADMAP_BANCO: 'teste', LEADMAP_PORTA: String(PORTA) }, stdio: ['ignore', 'ignore', fs.openSync(path.join(os.tmpdir(), 'leadmap-teste.log'), 'w')] });
  for (let i = 0; i < 200; i++) { if (await fetch(`${U}/vivo`).then((r) => r.ok, () => false)) break; await new Promise((ok) => setTimeout(ok, 100)); }
  cookie = (await entrar(` ${EMAIL.toUpperCase()} `, SENHA)).headers.get('set-cookie')!.split(';')[0]!;
  token = /name="leadmap" content="([^"]+)"/.exec(await pagina('/'))?.[1] ?? '';
  assert.ok(token, 'o servidor não respondeu');
});
after(async () => { p.kill(); await new Promise((ok) => p.on('exit', ok)); });

test('sem entrar não se vê nem se altera nada', async () => {
  for (const r of ['/', '/leads', '/crm', '/exportar.json', '/leads/exportar.csv', '/configuracoes']) { const x = await fetch(U + r, { redirect: 'manual' }); assert.equal(x.status, 302, r); assert.equal(x.headers.get('location'), '/entrar'); }
  assert.equal((await api('POST', '/api/leads', { nome: 'X' }, { 'X-LeadMap': token })).status, 401);
  const [corpo, assinatura] = [cookie.slice(0, cookie.lastIndexOf('.')), cookie.slice(cookie.lastIndexOf('.'))];
  for (const falso of ['leadmap=1', `${corpo.replace('=', '=9')}${assinatura}`, `${corpo}.AAAA`]) assert.equal((await fetch(U, { redirect: 'manual', headers: { Cookie: falso } })).status, 302);
  assert.ok(!(await (await fetch(`${U}/entrar`)).text()).includes(EMAIL));
});
test('só o acesso certo entra, e insistir bloqueia', async () => {
  const certo = await entrar(EMAIL, SENHA);
  assert.equal(certo.status, 303); assert.match(certo.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax/);
  for (const [e, s] of [[EMAIL, 'errada'], ['outro@teste.example', SENHA], [EMAIL, SENHA.toUpperCase()], ['', ''], [EMAIL, `${SENHA} `]] as const) { const r = await entrar(e, s); assert.equal(r.status, 401); assert.equal(r.headers.get('set-cookie'), null); }
  assert.equal((await entrar(EMAIL, SENHA)).status, 429, 'depois de cinco erros nem a senha certa entra');
});

test('recusa alteração sem token, de outra origem e com host estranho', async () => {
  assert.equal((await api('POST', '/api/leads', { nome: 'X' }, { Cookie: cookie })).status, 403);
  assert.equal((await api('POST', '/api/leads', { nome: 'X' }, { 'X-LeadMap': token, Cookie: cookie, Origin: 'https://ruim.example' })).status, 403);
  const status = await new Promise((ok) => http.get({ host: '127.0.0.1', port: PORTA, path: '/', headers: { Host: 'ruim.example' } }, (r) => { r.resume(); ok(r.statusCode); }));
  assert.equal(status, 421);
  assert.match((await fetch(U)).headers.get('content-security-policy')!, /script-src 'self'/);
});
test('todas as páginas abrem', async () => {
  for (const r of ['/', '/buscar', '/leads', '/crm', '/crm?ver=planilha', '/tarefas', '/relatorios?dias=7', '/relatorios?de=2026-01-01&ate=2026-02-01', '/relatorios?de=x&ate=2026-99-99', '/integracoes', '/leads?q=a&q=b', ...['aparencia', 'inicio', 'menu', 'negocio', 'funil', 'campos', 'etiquetas', 'dados'].map((s) => `/configuracoes?secao=${s}`)]) { const x = await abrir(r), h = await x.text(); assert.equal(x.status, 200, r); assert.ok(!/\[object |undefined|NaN/.test(h), r); }
  for (const r of ['/nada', '/mensagens', '/leads/abc', '/leads/99999999999', '/leads/-1']) assert.equal((await abrir(r)).status, 404, r);
  assert.equal((await abrir('/buscar?busca=99999999999')).status, 200);
  assert.equal((await abrir("/publico/%2e%2e/package.json")).status, 404);
});
test('ciclo do lead, com texto malicioso escapado', async () => {
  const { j } = await api('POST', '/api/leads', { nome: '<img src=x onerror=1>', telefone: '41999991234' });
  assert.ok(!(await pagina('/crm')).includes('<img src=x'));
  assert.equal((await api('PATCH', `/api/leads/${j.id}`, { email: 'ruim' })).status, 400);
  assert.equal((await api('PATCH', `/api/leads/${j.id}`, { coluna_id: 99 })).status, 400);
  await api('PATCH', `/api/leads/${j.id}`, { nome: 'Lead Um', valor: '1.234,50' });
  await api('POST', `/api/leads/${j.id}/mover`, { coluna_id: 5 });
  const l = await pagina(`/leads/${j.id}`);
  assert.match(l, /1\.234,50/); assert.match(l, /Foi de Novos para Fechados/);
  await api('POST', '/api/lote', { acao: 'excluir', ids: [j.id] });
  assert.equal((await abrir(`/leads/${j.id}`)).status, 404);
  await api('POST', '/api/lote', { acao: 'restaurar', ids: [j.id] });
  assert.equal((await abrir(`/leads/${j.id}`)).status, 200);
});
test('CSV entra uma vez só', async () => {
  const texto = 'Nome;Telefone;Cidade\nPadaria A;41 3322-1100;Curitiba\n;1;x\n';
  assert.match((await api('POST', '/api/importar-csv', { texto })).j.aviso, /^1 importados, 1 com/);
  assert.match((await api('POST', '/api/importar-csv', { texto })).j.aviso, /^0 importados, 1 já/);
});
test('chave de integração não volta para a tela nem para a exportação', async () => {
  await api('PATCH', '/api/config', { secao: 'integracoes', campo: 'google', valor: 'SEGREDO-123456' });
  assert.ok(!(await pagina('/integracoes')).includes('SEGREDO'));
  assert.ok(!(await pagina('/exportar.json')).includes('SEGREDO'));
  assert.equal((await api('PATCH', '/api/config', { secao: '__proto__', campo: 'x', valor: 1 })).status, 400);
});
test('exportar, apagar e importar devolve tudo; arquivo ruim não estraga', async () => {
  const copia = JSON.parse(await pagina('/exportar.json'));
  await api('POST', '/api/apagar');
  assert.match(await pagina('/leads'), /ainda não tem leads/);
  const ruim = structuredClone(copia); ruim.tabelas.leads[0].coluna_id = 999;
  assert.equal((await api('POST', '/api/importar', ruim)).status, 400);
  assert.equal((await api('POST', '/api/importar', copia)).status, 200);
  assert.match(await pagina('/leads'), /Lead Um/);
  assert.match(await pagina('/integracoes'), /termina em 3456/);
});
test('cópia guardada volta com um clique', async () => {
  await api('POST', '/api/copias'); await api('POST', '/api/apagar');
  const ids = [...(await pagina('/configuracoes?secao=dados')).matchAll(/copias\/(\d+)\/restaurar/g)].map((m) => Number(m[1]));
  assert.ok(ids.length >= 2);
  assert.equal((await api('POST', `/api/copias/${ids[1]}/restaurar`)).status, 200);
  assert.match(await pagina('/leads'), /Lead Um/);
  const novo = await api('POST', '/api/leads', { nome: 'Depois da cópia' });
  assert.equal(novo.status, 200, 'a numeração continua depois de restaurar');
});
test('funil: colunas, etiquetas, campos, tarefas e lote', async () => {
  const ok = async (m: string, r: string, c?: unknown) => { const x = await api(m, r, c); assert.equal(x.status, 200, `${m} ${r} ${JSON.stringify(x.j)}`); return x.j; };
  const ids: number[] = []; for (const n of ['A', 'B', 'C']) ids.push((await ok('POST', '/api/leads', { nome: `Lote ${n}` })).id);
  const ordem = async (c: number) => { const h = (await pagina('/crm')).split(`id="coluna-${c}"`)[1]!.split('</section>')[0]!; return [...h.matchAll(/data-lead="(\d+)"/g)].map((m) => Number(m[1])); };
  await ok('POST', '/api/lote', { acao: 'mover', ids, valor: 2 }); assert.deepEqual((await ordem(2)).slice(-3), ids);
  await ok('POST', `/api/leads/${ids[2]}/mover`, { coluna_id: 2, antes_de: ids[0] }); assert.deepEqual((await ordem(2)).slice(-3), [ids[2], ids[0], ids[1]]);
  await ok('POST', '/api/etiquetas', { nome: 'VIP', lead_id: ids[0] }); await ok('POST', '/api/etiquetas', { nome: 'vip' });
  assert.match((await api('PATCH', '/api/etiquetas/1', { nome: 'vip' })).j.erro, /Já existe/);
  await ok('POST', '/api/lote', { acao: 'etiqueta', ids, valor: 5 }); assert.equal((await ordem(5)).filter((i) => ids.includes(i)).length, 3);
  await ok('PATCH', `/api/leads/${ids[0]}/etiquetas/5`, { ligar: false });
  await ok('POST', '/api/campos', { nome: 'Plano', tipo: 'lista', opcoes: 'Ouro, Prata' }); await ok('PATCH', `/api/leads/${ids[0]}`, { extra_1: 'Ouro' });
  assert.match(await pagina(`/leads/${ids[0]}`), /<option selected>Ouro/);
  await ok('POST', '/api/colunas', { nome: 'Nova' }); await ok('POST', '/api/colunas/7/mover', { para: 0 }); await ok('PATCH', '/api/colunas/7', { tipo: 'ganho', limite: 3 }); await ok('DELETE', '/api/colunas/5');
  assert.equal((await ordem(7)).filter((i) => ids.includes(i)).length, 3);
  await ok('POST', '/api/tarefas', { titulo: 'Ligar', tipo: 'ligacao', vence_em: '2026-01-01T10:00', lead_id: ids[0] }); await ok('PATCH', '/api/tarefas/1', { concluida: true });
  assert.match(await pagina(`/leads/${ids[0]}`), /Concluiu: Ligar/);
  await ok('POST', '/api/exemplos'); assert.match(await pagina('/'), /empresas inventadas/); await ok('DELETE', '/api/exemplos');
});
test('sair encerra a sessão no aparelho', async () => {
  const r = await fetch(`${U}/sair`, { method: 'POST', headers: { Cookie: cookie, 'X-LeadMap': token } });
  assert.match(r.headers.get('set-cookie')!, /^leadmap=; .*Max-Age=0/);
});
