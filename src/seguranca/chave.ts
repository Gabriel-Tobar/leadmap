import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { CHAVE } from '../ambiente.ts';

/** Uma chave diferente para cada uso, todas derivadas da principal. */
export const derivar = (uso: string): Buffer => Buffer.from(hkdfSync('sha256', CHAVE, '', `leadmap:${uso}`, 32));
const DADOS = derivar('dados');

export function cifrar(texto: string | Buffer): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', DADOS, iv);
  const corpo = Buffer.concat([c.update(texto), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), corpo]).toString('base64')}`;
}
export function decifrar(guardado: string): Buffer {
  if (!guardado.startsWith('v1:')) throw new Error('Formato cifrado desconhecido.');
  const b = Buffer.from(guardado.slice(3), 'base64'), d = createDecipheriv('aes-256-gcm', DADOS, b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
