// Gera LEADMAP_ACESSO a partir do e-mail e da senha digitados. Só o resultado, que é irreversível, sai daqui.
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
let email = process.env.EMAIL, senha = process.env.SENHA;
if (!email || !senha) {
  const r = createInterface({ input: process.stdin, output: process.stderr });
  email = await r.question('E-mail: '); senha = await r.question('Senha: '); r.close();
}
const sal = randomBytes(16);
console.log(`${sal.toString('hex')}:${scryptSync(`${email.trim().toLowerCase()}\0${senha.normalize('NFC')}`, sal, 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }).toString('hex')}`);
