import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ACESSO } from '../ambiente.ts';
import { rodar, um } from '../dados/banco.ts';
import { derivar } from './chave.ts';

const DIAS = 30, LIMITE = 5, JANELA = 15 * 60000;
// O hash do acesso entra na assinatura: trocar a senha encerra todas as sessões abertas.
const SESSAO = createHmac('sha256', derivar('sessao')).update(ACESSO).digest();
const assinar = (uso: string, texto: string) => createHmac('sha256', SESSAO).update(`${uso}:${texto}`).digest('base64url');
const iguais = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

const CUSTO = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const embaralhar = (email: string, senha: string, sal: Buffer) => new Promise<Buffer>((ok, falha) =>
  scrypt(`${email.trim().toLowerCase()}\0${senha.normalize('NFC')}`, sal, 64, CUSTO, (e, h) => (e ? falha(e) : ok(h))));

export async function conferirAcesso(email: string, senha: string): Promise<boolean> {
  const [sal, certo] = ACESSO.split(':') as [string, string];
  return timingSafeEqual(await embaralhar(email, senha, Buffer.from(sal, 'hex')), Buffer.from(certo, 'hex'));
}

const origemDe = (ip: string) => assinar('ip', ip).slice(0, 22);
/** Registra a tentativa antes de conferir, para que várias ao mesmo tempo não passem do limite. */
export async function podeTentar(ip: string): Promise<boolean> {
  const desde = new Date(Date.now() - JANELA).toISOString();
  await rodar('DELETE FROM tentativas WHERE criado_em < ?', desde);
  await rodar('INSERT INTO tentativas (origem, criado_em) VALUES (?,?)', origemDe(ip), new Date().toISOString());
  return (await um<{ n: number }>('SELECT count(*) AS n FROM tentativas WHERE origem = ? AND criado_em >= ?', origemDe(ip), desde))!.n <= LIMITE;
}
export const limparTentativas = (ip: string) => rodar('DELETE FROM tentativas WHERE origem = ?', origemDe(ip));

export const DURACAO = DIAS * 86400;
export function novaSessao(): string {
  const corpo = `${Date.now() + DURACAO * 1000}.${randomBytes(16).toString('base64url')}`;
  return `${corpo}.${assinar('sessao', corpo)}`;
}
export function sessaoValida(s: string | undefined): boolean {
  const i = s?.lastIndexOf('.') ?? -1;
  return !!s && i > 0 && iguais(s.slice(i + 1), assinar('sessao', s.slice(0, i))) && Number(s.split('.')[0]) > Date.now();
}
/** Toda alteração precisa apresentar este código, que só as páginas desta sessão conhecem. */
export const tokenDe = (sessao: string): string => assinar('pagina', sessao);
export const tokenValido = (sessao: string, recebido: unknown): boolean => typeof recebido === 'string' && iguais(recebido, tokenDe(sessao));
