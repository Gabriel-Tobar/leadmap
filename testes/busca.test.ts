import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import type { Medidas } from '../src/servicos/relatorio.ts';
import type { Achado } from '../src/integracoes/tipos.ts';

Object.assign(process.env, { LEADMAP_BANCO: 'teste', LEADMAP_CHAVE: 'ef'.repeat(32), LEADMAP_ACESSO: `${'0'.repeat(32)}:${'0'.repeat(128)}` });
const { fecharBanco } = await import('../src/dados/banco.ts');
const { unir, serveAosFiltros, guardarAchados } = await import('../src/servicos/busca.ts');
const { etiquetarLeads, leadsDoQuadro, listarEtiquetas, listarLeads, obterLead } = await import('../src/dados/leads.ts');
const { anterior, avaliar, comparar } = await import('../src/servicos/relatorio.ts');
after(fecharBanco);

test('lead pesquisado fica fora do CRM até receber etiqueta, e vai para a coluna dela', async () => {
  const a: Achado = { origem: 'receita', origem_id: '9', nome: 'Loja X', categoria: null, telefone: '(41) 3322-1100', email: null, site: null, instagram: null, endereco: null, bairro: null, cidade: 'Curitiba', uf: 'PR', cep: null, lat: null, lng: null, nota: null, avaliacoes: null, link_mapa: null };
  const { ids: [id] } = await guardarAchados([a]);
  assert.equal((await guardarAchados([{ ...a, contato: 'Ana' }])).novos.length, 0, 'não duplica');
  assert.equal((await obterLead(id!))!.contato, 'Ana', 'só completa o que faltava');
  assert.equal((await listarLeads()).length, 1); assert.equal((await leadsDoQuadro()).length, 0);
  const e = (await listarEtiquetas()).find((x) => x.nome === 'Interessado')!;
  await etiquetarLeads([id!], e.id);
  assert.equal((await leadsDoQuadro())[0]!.coluna.nome, 'Em conversa');
});
test('une a mesma empresa vinda do mapa e da Receita', () => {
  const base = { categoria: null, telefone: null, email: null, site: null, instagram: null, endereco: null, bairro: null, cidade: null, uf: null, cep: null, nota: null, avaliacoes: null, link_mapa: null };
  const r = unir([[{ ...base, origem: 'osm', origem_id: '1', nome: 'Café Azul', telefone: '4133221100', lat: -25, lng: -49 }], [{ ...base, origem: 'receita', origem_id: '2', nome: 'CAFE AZUL', telefone: '4133334455', contato: 'Ana Lima', lat: null, lng: null }, { ...base, origem: 'receita', origem_id: '3', nome: 'Outro', lat: null, lng: null }]]);
  assert.equal(r.length, 2);
  assert.deepEqual([r[0]!.contato, r[0]!.telefone2, r[0]!.lat], ['Ana Lima', '4133334455', -25]);
  const f = { dono: 'lima', quantidade: 1, site: 'sem' as const, instagram: false, telefone: true, telefone2: true };
  assert.ok(serveAosFiltros(r[0]!, f)); assert.ok(!serveAosFiltros(r[0]!, { ...f, dono: 'souza' })); assert.ok(!serveAosFiltros(r[0]!, { ...f, site: 'com' }));
});
test('relatório: compara com o período anterior', () => {
  const m = (x: Partial<Medidas>): Medidas => ({ encontrados: 0, crm: 0, contatos: 0, buscas: 0, tarefas: 0, ganhos: 0, perdidos: 0, valor: 0, aproveitamento: null, ...x });
  const v = (a: Medidas, b: Medidas) => avaliar(comparar(a, b), a, b).estado;
  assert.equal(v(m({ contatos: 5, ganhos: 2, valor: 900 }), m({ contatos: 3, ganhos: 1, valor: 500 })), 'melhor');
  assert.equal(v(m({ encontrados: 90, contatos: 1 }), m({ encontrados: 10, contatos: 9, ganhos: 1, valor: 500 })), 'pior');
  assert.equal(v(m({ contatos: 1 }), m({})), 'primeiro'); assert.equal(v(m({}), m({ contatos: 1 })), 'vazio');
  assert.equal(comparar(m({ contatos: 3 }), m({ contatos: 2 })).find((i) => i.chave === 'contatos')!.variacao, 50);
  assert.equal(comparar(m({ perdidos: 3 }), m({ perdidos: 2 })).find((i) => i.chave === 'perdidos')!.bom, false);
  const p = anterior({ de: new Date(2026, 2, 1), ate: new Date(2026, 3, 1), nome: '' });
  assert.equal(p.de.getTime(), new Date(2026, 0, 29).getTime());
});
