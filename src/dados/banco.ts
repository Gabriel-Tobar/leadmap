import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';
import { BANCO, NUVEM, RAIZ } from '../ambiente.ts';
import { CERTIFICADO } from './certificado.ts';

type Resposta = { rows: unknown[]; mudou: number };
type Executar = (sql: string, valores: unknown[]) => Promise<Resposta>;
interface Motor { executar: Executar; transacao<T>(f: (e: Executar) => Promise<T>): Promise<T>; fechar(): Promise<void> }

pg.types.setTypeParser(20, Number); // contagens e valores em centavos cabem com folga em um número

function postgres(): Motor {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(BANCO);
  const pool = new pg.Pool({ connectionString: BANCO, max: NUVEM ? 4 : 8, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000, ssl: local ? false : { ca: CERTIFICADO, rejectUnauthorized: true } });
  pool.on('error', (e) => console.error('Conexão com o banco:', e.message));
  if (NUVEM) attachDatabasePool(pool);
  const com = (c: pg.Pool | pg.PoolClient): Executar => async (sql, valores) => { const r = await c.query(sql, valores); return { rows: r.rows, mudou: r.rowCount ?? 0 }; };
  return {
    executar: com(pool), fechar: () => pool.end(),
    async transacao(f) {
      const c = await pool.connect();
      try { await c.query('BEGIN'); const r = await f(com(c)); await c.query('COMMIT'); c.release(); return r; }
      catch (e) { await c.query('ROLLBACK').then(() => c.release(), (x: Error) => c.release(x)); throw e; }
    },
  };
}
/** Postgres dentro do próprio processo, vazio a cada vez. Só para os testes. */
async function deTeste(): Promise<Motor> {
  const { PGlite } = await import('@electric-sql/pglite');
  const banco = new PGlite();
  await banco.exec(fs.readFileSync(path.join(RAIZ, 'banco/001_estrutura.sql'), 'utf8'));
  const com = (c: Pick<typeof banco, 'query'>): Executar => async (sql, valores) => { const r = await c.query(sql, valores); return { rows: r.rows, mudou: r.affectedRows ?? 0 }; };
  return { executar: com(banco), fechar: () => banco.close(), transacao: (f) => banco.transaction((t) => f(com(t as unknown as typeof banco))) as never };
}

const motor = BANCO === 'teste' ? await deTeste() : postgres();
const emTransacao = new AsyncLocalStorage<Executar>();

function executar(sql: string, valores: unknown[]): Promise<Resposta> {
  let n = 0;
  // O Postgres numera os parâmetros e não aceita o caractere nulo em textos.
  return (emTransacao.getStore() ?? motor.executar)(sql.replace(/\?/g, () => `$${++n}`), valores.map((v) => (typeof v === 'string' ? v.replaceAll('\0', '') : v ?? null)));
}
export const todos = async <T>(sql: string, ...valores: unknown[]): Promise<T[]> => (await executar(sql, valores)).rows as T[];
export const um = async <T>(sql: string, ...valores: unknown[]): Promise<T | undefined> => (await executar(sql, valores)).rows[0] as T | undefined;
/** Executa e devolve quantas linhas mudaram. */
export const rodar = async (sql: string, ...valores: unknown[]): Promise<number> => (await executar(sql, valores)).mudou;
/** Tudo ou nada. Uma transação dentro de outra faz parte da primeira. */
export const transacao = <T>(f: () => Promise<T>): Promise<T> => (emTransacao.getStore() ? f() : motor.transacao((e) => emTransacao.run(e, f)));
export const fecharBanco = (): Promise<void> => motor.fechar();
/** Os números de identificação vão até aqui; qualquer outra coisa vinda da URL não existe. */
export const idValido = (n: number): boolean => Number.isInteger(n) && n > 0 && n <= 2147483647;
