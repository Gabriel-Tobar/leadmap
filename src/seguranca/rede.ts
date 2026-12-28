import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { AGENTE } from '../ambiente.ts';

const bloqueados = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) bloqueados.addSubnet(ip, bits, 'ipv4');

export function ipPublico(ip: string): boolean {
  if (net.isIPv4(ip)) return !bloqueados.check(ip, 'ipv4');
  if (!net.isIPv6(ip)) return false;
  // Em IPv6 só o bloco global 2000::/3 é público; ficam de fora também 6to4, Teredo e documentação.
  const primeiro = parseInt(ip.split(':')[0] || '0', 16);
  return primeiro >= 0x2000 && primeiro <= 0x3fff && primeiro !== 0x2002
    && !/^2001:(0{1,4}|db8)?:/i.test(ip);
}

const LIMITE = 1_500_000;

function pedir(url: URL): Promise<{ status: number; destino?: string; corpo: string }> {
  return new Promise((ok, falha) => {
    const cliente = url.protocol === 'https:' ? https : http;
    const req = cliente.get(url, {
      headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${AGENTE})`, Accept: 'text/html', 'Accept-Encoding': 'identity' },
      timeout: 9000,
      signal: AbortSignal.timeout(15000),
      // A checagem acontece na mesma resolução usada para conectar, então o DNS não muda no meio do caminho.
      lookup: (host, opcoes, pronto) => {
        dns.lookup(host, { ...opcoes, all: true }, (erro, lista) => {
          if (erro) return pronto(erro, '', 4);
          if (!lista.length || lista.some((e) => !ipPublico(e.address))) {
            return pronto(new Error('Endereço de rede interna bloqueado.'), '', 4);
          }
          if (opcoes.all) (pronto as unknown as (e: null, l: dns.LookupAddress[]) => void)(null, lista);
          else pronto(null, lista[0]!.address, lista[0]!.family);
        });
      },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        return ok({ status, destino: res.headers.location, corpo: '' });
      }
      const partes: Buffer[] = [];
      let total = 0;
      const fim = () => ok({ status, corpo: Buffer.concat(partes).toString('utf8') });
      res.on('data', (p: Buffer) => {
        partes.push(p);
        total += p.length;
        if (total > LIMITE) { fim(); res.destroy(); }
      });
      res.on('end', fim);
      res.on('error', falha);
    });
    req.on('timeout', () => req.destroy(new Error('O site demorou demais para responder.')));
    req.on('error', falha);
  });
}

/** Baixa uma página de um endereço vindo de fora, sem permitir acesso à rede interna. */
export async function baixarPagina(endereco: string): Promise<{ url: string; html: string }> {
  let url = new URL(endereco);
  for (let salto = 0; salto < 5; salto++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Endereço inválido.');
    const nome = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(nome) && !ipPublico(nome)) throw new Error('Endereço de rede interna bloqueado.');
    if (url.port && !['80', '443'].includes(url.port)) throw new Error('Porta não permitida.');
    const r = await pedir(url);
    if (r.destino) { url = new URL(r.destino, url); continue; }
    if (r.status >= 400) throw new Error(`O site respondeu com erro ${r.status}.`);
    return { url: url.href, html: r.corpo };
  }
  throw new Error('O site redirecionou vezes demais.');
}
