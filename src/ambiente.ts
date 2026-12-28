import path from 'node:path';

// Servidores na nuvem usam o horário de Londres; "hoje" aqui é o dia no Brasil.
process.env.TZ = 'America/Sao_Paulo';

export const NUVEM = !!process.env.VERCEL;
export const RAIZ = path.resolve(import.meta.dirname, '..');
export const PORTA = Number(process.env.LEADMAP_PORTA ?? 4780);
/** No computador, só aceita conexões dele mesmo. Na nuvem quem recebe é a Vercel. */
export const HOST = '127.0.0.1';
export const AGENTE = 'LeadMap/1.0';

function exigir(nome: string, formato: RegExp, ajuda: string): string {
  const v = process.env[nome]?.trim() ?? '';
  if (!formato.test(v)) throw new Error(`Falta a variável ${nome}. ${ajuda}`);
  return v;
}
/** Cifra as chaves de integração e as cópias, e assina a sessão. */
export const CHAVE = Buffer.from(exigir('LEADMAP_CHAVE', /^[0-9a-f]{64}$/i, 'São 64 caracteres hexadecimais.'), 'hex');
/** Hash do e-mail com a senha, feito por `npm run acesso`. O original não fica guardado em lugar nenhum. */
export const ACESSO = exigir('LEADMAP_ACESSO', /^[0-9a-f]{32}:[0-9a-f]{128}$/i, 'Gere com: npm run acesso');
export const BANCO = exigir('LEADMAP_BANCO', /^(postgres(ql)?:\/\/|teste$)/, 'É o endereço do banco Postgres.');
