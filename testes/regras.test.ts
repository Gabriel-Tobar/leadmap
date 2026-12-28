import './preparar.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cnpjValido, enderecoSite, formatarTelefone, lerValor, linkWhatsapp, quando, telefoneDeFonte } from '../src/servicos/formatos.ts';
import { ipPublico, baixarPagina } from '../src/seguranca/rede.ts';
import { escreverCsv, lerCsv, colunaDoCsv } from '../src/servicos/csv.ts';
import { extrairContatos } from '../src/integracoes/site.ts';
import { acharSegmento } from '../src/integracoes/segmentos.ts';
import { pontuar } from '../src/servicos/pontuacao.ts';
import { html } from '../src/telas/html.ts';

test('telefone, WhatsApp e valor', () => {
  assert.equal(formatarTelefone('+55 41 99999-1234'), '(41) 99999-1234');
  assert.equal(formatarTelefone('+55 41 3322 1100;+55 41 9'), '(41) 3322-1100');
  assert.equal(linkWhatsapp({ telefone: '(41) 99999-1234', whatsapp: null }), 'https://wa.me/5541999991234');
  assert.equal(linkWhatsapp({ telefone: '(41) 3322-1100', whatsapp: null }), null);
  for (const [v, c] of [['1.500,00', 150000], ['1500', 150000], ['1.500', 150000], ['R$ 12,5', 1250], ['1500.50', 150050], ['', 0], [80, 8000]] as const) assert.equal(lerValor(v), c, String(v));
});
test('telefones falsos da Receita somem e celular antigo ganha o 9', () => {
  for (const v of ['000000000000', '4123456789', '4190000000', '1199999999']) assert.equal(telefoneDeFonte(v), null, v);
  assert.equal(telefoneDeFonte('4187988584'), '(41) 98798-8584');
  assert.equal(telefoneDeFonte('0800 722 1234'), '0800 722 1234');
});
test('CNPJ e site', () => {
  assert.ok(cnpjValido('00.000.000/0001-91'));
  assert.ok(!cnpjValido('00.000.000/0001-92'));
  assert.equal(enderecoSite('empresa.com.br'), 'https://empresa.com.br/');
  assert.equal(enderecoSite('javascript:alert(1)'), null);
});
test('prazo atrasado', () => {
  assert.equal(quando('2026-01-10T09:00', '2026-01-10T10:00').atrasada, true);
  assert.equal(quando('2026-01-10T11:00', '2026-01-10T10:00').texto, 'Hoje, 11:00');
  assert.equal(quando('2026-01-10', '2026-01-10T10:00').atrasada, false);
});
test('rede interna fica bloqueada', async () => {
  for (const ip of ['127.0.0.1', '10.1.1.1', '192.168.0.1', '169.254.169.254', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '2002:7f00:1::', '100.64.0.1']) assert.equal(ipPublico(ip), false, ip);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.equal(ipPublico(ip), true, ip);
  for (const u of ['http://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'file:///c:/x', 'http://2130706433/']) await assert.rejects(baixarPagina(u), Error, u);
});
test('CSV: aspas, separador e fórmulas', () => {
  assert.deepEqual(lerCsv('Nome;Cidade\r\n"Bar; do ""Zé""";Lapa\r\n\r\n'), [['Nome', 'Cidade'], ['Bar; do "Zé"', 'Lapa']]);
  assert.equal(colunaDoCsv('Município'), 'cidade');
  assert.ok(escreverCsv([['=1+1', 'a;b']]).endsWith(`'=1+1;"a;b"`));
});
test('contatos no site', () => {
  const d = extrairContatos('<a href="https://wa.me/5541999991234">x</a> foto@2x.png eu@loja.com.br contato@loja.com.br <a href="https://instagram.com/p/abc">p</a><a href="https://www.instagram.com/loja.oficial/">i</a> CNPJ 00.000.000/0001-91');
  assert.deepEqual(d, { email: 'contato@loja.com.br', whatsapp: '41999991234', instagram: 'https://www.instagram.com/loja.oficial', cnpj: '00000000000191' });
});
test('segmentos aceitam acento, plural e nomes específicos', () => {
  assert.equal(acharSegmento('dentistas')?.segmento.nome, 'Dentista');
  assert.equal(acharSegmento('OTICA')?.segmento.nome, 'Ótica');
  assert.equal(acharSegmento('pizzaria')?.nome, 'pizzaria');
  assert.equal(acharSegmento('xyz'), null);
});
test('pontuação ignora o que a fonte não informou', () => {
  const n = { meta: 0, segmentos: 'padaria', cidades: 'Curitiba', nota_min: 4, avaliacoes_min: 10, pesos: { telefone: 3, email: 0, com_site: 0, sem_site: 0, instagram: 0, nota: 1, avaliacoes: 1, segmento: 2, cidade: 2 } };
  assert.equal(pontuar({ telefone: '1', categoria: 'Padaria', cidade: 'curitiba' }, n).pontos, 100);
  assert.equal(pontuar({ telefone: null, categoria: 'Bar', cidade: null }, n).pontos, 0);
});
test('html escapa valores', () => {
  assert.equal(html`<b title="${'"><script>'}">${['<i>', html`<u>`]}</b>`.texto, '<b title="&quot;&gt;&lt;script&gt;">&lt;i&gt;<u></b>');
});
