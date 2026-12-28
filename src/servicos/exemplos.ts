import { rodar, transacao, um } from '../dados/banco.ts';
import { criarLeads, listarColunas } from '../dados/leads.ts';

const NOMES: [string, string, string, string, string, number, number, number, 'frio' | 'morno' | 'quente'][] = [
  ['Padaria Trigo Manso', 'Padaria', 'Curitiba', 'PR', 'Água Verde', -25.455, -49.281, 180000, 'quente'],
  ['Clínica Vértice', 'Clínica médica', 'Curitiba', 'PR', 'Batel', -25.442, -49.29, 640000, 'morno'],
  ['Oficina Dois Irmãos', 'Oficina mecânica', 'São José dos Pinhais', 'PR', 'Centro', -25.535, -49.206, 95000, 'frio'],
  ['Studio Aresta Arquitetura', 'Arquitetura', 'Curitiba', 'PR', 'Juvevê', -25.414, -49.261, 420000, 'quente'],
  ['Pet Shop Focinho', 'Pet shop', 'Pinhais', 'PR', 'Maria Antonieta', -25.434, -49.19, 120000, 'morno'],
  ['Restaurante Casa Lume', 'Restaurante', 'Curitiba', 'PR', 'São Francisco', -25.425, -49.277, 310000, 'quente'],
  ['Ótica Prisma', 'Ótica', 'Colombo', 'PR', 'Alto Maracanã', -25.35, -49.2, 150000, 'frio'],
  ['Academia Passo Firme', 'Academia', 'Curitiba', 'PR', 'Portão', -25.476, -49.293, 270000, 'morno'],
  ['Imobiliária Pinheiral', 'Imobiliária', 'Curitiba', 'PR', 'Cabral', -25.406, -49.254, 860000, 'quente'],
  ['Floricultura Ipê', 'Floricultura', 'Araucária', 'PR', 'Centro', -25.585, -49.404, 70000, 'frio'],
  ['Dentista Sorriso Largo', 'Dentista', 'Curitiba', 'PR', 'Boa Vista', -25.386, -49.246, 390000, 'morno'],
  ['Café Neblina', 'Cafeteria', 'Curitiba', 'PR', 'Centro', -25.431, -49.271, 110000, 'morno'],
];
/** Empresas inventadas, marcadas com a origem "Exemplo" para sair com um clique. */
export const carregarExemplos = (): Promise<void> => transacao(async () => {
  await removerExemplos();
  const colunas = await listarColunas(), lista = [...NOMES.entries()].reverse();
  const ids = await criarLeads(lista.map(([i, [nome, categoria, cidade, uf, bairro, lat, lng, valor, temperatura]]) => ({
    dados: {
      nome, categoria, cidade, uf, bairro, lat, lng, valor: valor / 100, temperatura, telefone: `(41) 90000-${String(1000 + i * 7)}`,
      nota: 3.8 + (i % 6) * 0.2, avaliacoes: 8 + i * 23, site: i % 3 ? `https://exemplo-${i}.example` : null, email: i % 2 ? `contato@exemplo-${i}.example` : null,
    }, origem: 'exemplo', origemId: `exemplo-${i}`, colunaId: colunas[[0, 1, 0, 2, 0, 3, 1, 2, 4, 5, 1, 0][i]! % colunas.length]!.id,
  })));
  const datas = lista.map(([i]) => new Date(Date.now() - [0, 1, 1, 3, 4, 6, 8, 9, 15, 17, 21, 26][i]! * 86400000 - i * 600000).toISOString());
  await rodar('UPDATE leads l SET criado_em = x.d, movido_em = x.d FROM unnest(?::int[], ?::text[]) AS x(id, d) WHERE l.id = x.id', ids, datas);
  await rodar("INSERT INTO atividades (lead_id, tipo, texto, criado_em) SELECT x.id, 'criado', 'Lead de exemplo', x.d FROM unnest(?::int[], ?::text[]) AS x(id, d) ORDER BY x.d", ids, datas);
});
export const removerExemplos = (): Promise<number> => rodar("DELETE FROM leads WHERE origem = 'exemplo'");
export const temExemplos = async (): Promise<boolean> => !!await um("SELECT 1 AS sim FROM leads WHERE origem = 'exemplo' AND excluido_em IS NULL LIMIT 1");
