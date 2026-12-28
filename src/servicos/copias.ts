import { gunzipSync, gzipSync } from 'node:zlib';
import { carregarConfig, config, salvarSecao, SEGREDOS } from '../dados/config.ts';
import { rodar, todos, transacao, um } from '../dados/banco.ts';
import { ErroUsuario } from '../integracoes/tipos.ts';
import { cifrar, decifrar } from '../seguranca/chave.ts';

const TABELAS = ['config', 'colunas', 'etiquetas', 'campos', 'leads', 'lead_etiquetas', 'atividades', 'tarefas'] as const;
const COM_ID = ['colunas', 'etiquetas', 'campos', 'leads', 'atividades', 'tarefas', 'buscas'];
const GUARDAR = 14;

/** Tudo em texto aberto, sem as chaves de integração. */
export async function exportarTudo(): Promise<{ formato: string; versao: number; exportado_em: string; tabelas: Record<string, Record<string, unknown>[]> }> {
  const tabelas = Object.fromEntries(await Promise.all(TABELAS.map(async (t) => [t, await todos(`SELECT * FROM ${t}`)]))) as Record<string, Record<string, unknown>[]>;
  tabelas.config = tabelas.config!.map((l) => (l.chave === 'integracoes' ? { ...l, valor: JSON.stringify({ ...JSON.parse(l.valor as string), ...Object.fromEntries(SEGREDOS.map((s) => [s, ''])) }) } : l));
  return { formato: 'leadmap', versao: 1, exportado_em: new Date().toISOString(), tabelas };
}

/** Guarda uma cópia cifrada de tudo dentro do próprio banco. Ficam as mais novas. */
export async function copiarBanco(motivo: string): Promise<void> {
  const conteudo = cifrar(gzipSync(JSON.stringify(await exportarTudo())));
  await rodar('INSERT INTO copias (motivo, tamanho, conteudo, criado_em) VALUES (?,?,?,?)', motivo, conteudo.length, conteudo, new Date().toISOString());
  await rodar('DELETE FROM copias WHERE id NOT IN (SELECT id FROM copias ORDER BY id DESC LIMIT ?)', GUARDAR);
}
export const listarCopias = () => todos<{ id: number; motivo: string; tamanho: number; criado_em: string }>('SELECT id, motivo, tamanho, criado_em FROM copias ORDER BY id DESC');
export async function restaurarCopia(id: number): Promise<void> {
  const c = await um<{ conteudo: string }>('SELECT conteudo FROM copias WHERE id = ?', id);
  if (!c) throw new ErroUsuario('Esta cópia não existe mais.');
  await importarTudo(JSON.parse(gunzipSync(decifrar(c.conteudo)).toString('utf8')), 'Antes de restaurar');
}

/** Limpeza e cópia do dia. O registro no banco garante que rode uma vez, mesmo com vários pedidos juntos. */
export async function rotinaDiaria(): Promise<void> {
  const hoje = new Date().toLocaleDateString('sv-SE');
  if (!await rodar("INSERT INTO config VALUES ('rotina', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor WHERE config.valor <> excluded.valor", JSON.stringify(hoje))) return;
  const { guardar_buscas, backup } = config().dados;
  const antes = (dias: number) => new Date(Date.now() - dias * 86400000).toISOString();
  await rodar('DELETE FROM buscas WHERE fixada = 0 AND criado_em < ?', antes(guardar_buscas));
  await rodar('DELETE FROM leads WHERE excluido_em < ?', antes(30));
  if (backup && await um('SELECT 1 AS sim FROM leads LIMIT 1')) await copiarBanco('Cópia do dia');
}

export async function importarTudo(arquivo: unknown, motivo = 'Antes de importar'): Promise<void> {
  const a = arquivo as { formato?: string; versao?: number; tabelas?: Record<string, Record<string, unknown>[]> };
  if (a?.formato !== 'leadmap' || a.versao !== 1 || !a.tabelas || TABELAS.some((t) => !Array.isArray(a.tabelas![t]))) throw new ErroUsuario('Este arquivo não é uma exportação do LeadMap.');
  if (!a.tabelas.colunas!.length) throw new ErroUsuario('A exportação está sem as colunas do funil.');
  await copiarBanco(motivo);
  const atuais = config().integracoes;
  try {
    await transacao(async () => {
      for (const t of ['buscas', ...[...TABELAS].reverse()]) await rodar(`DELETE FROM ${t}`);
      for (const t of TABELAS) {
        const permitidas = new Set((await todos<{ c: string }>("SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'leadmap' AND table_name = ?", t)).map((x) => x.c));
        const linhas = a.tabelas![t]!;
        // Só as colunas presentes no arquivo; as que faltam ficam com o valor padrão do banco.
        const cols = [...new Set(linhas.flatMap((l) => Object.keys(l)))].filter((c) => permitidas.has(c)).join(',');
        for (let i = 0; cols && i < linhas.length; i += 1000) await rodar(`INSERT INTO ${t} (${cols}) SELECT ${cols} FROM json_populate_recordset(NULL::${t}, ?::json)`, JSON.stringify(linhas.slice(i, i + 1000)).replaceAll('\\u0000', ''));
      }
      for (const t of COM_ID) await todos(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), (SELECT coalesce(max(id), 0) + 1 FROM ${t}), false)`);
      await carregarConfig();
      await salvarSecao('integracoes', { ...config().integracoes, ...Object.fromEntries(SEGREDOS.map((s) => [s, atuais[s]])) });
    });
  } finally { await carregarConfig(); }
}

export async function apagarTudo(): Promise<void> {
  await copiarBanco('Antes de apagar');
  await transacao(async () => { for (const t of ['atividades', 'tarefas', 'lead_etiquetas', 'leads', 'buscas']) await rodar(`DELETE FROM ${t}`); });
}
