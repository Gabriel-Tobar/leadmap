import { baixarPagina } from '../seguranca/rede.ts';
import { cnpjValido, digitos, telefoneBr } from '../servicos/formatos.ts';

export interface DadosSite { email?: string; whatsapp?: string; telefone?: string; instagram?: string; facebook?: string; linkedin?: string; cnpj?: string }

/** Lê os contatos que a própria empresa publica na página dela. */
export function extrairContatos(html: string): DadosSite {
  const h = html.replace(/&amp;/g, '&').replace(/&#64;|%40/g, '@').replace(/\\\//g, '/');
  const d: DadosSite = {};
  const emails = [...h.matchAll(/[a-z0-9._+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,10}/gi)].map((m) => m[0].toLowerCase())
    .filter((e) => !/\.(png|jpe?g|gif|webp|svg|css|js)$|sentry|wixpress|example|exemplo|seuemail|email@|dominio|@2x/.test(e));
  d.email = emails.find((e) => /^(contato|comercial|vendas|atendimento)/.test(e)) ?? emails[0];
  d.whatsapp = telefoneBr(/(?:wa\.me\/|whatsapp\.com\/send\/?\?[^"'\s<>]{0,200}?phone=)\+?(\d{10,14})/i.exec(h)?.[1]) ?? undefined;
  d.telefone = telefoneBr(/href=["']tel:([^"']{8,24})["']/i.exec(h)?.[1]) ?? undefined;
  const insta = [...h.matchAll(/instagram\.com\/([a-z0-9._]{2,30})\b/gi)].map((m) => m[1]!).find((u) => !['p', 'reel', 'reels', 'explore', 'accounts', 'stories', 'embed.js', 'tv'].includes(u.toLowerCase()));
  if (insta) d.instagram = `https://www.instagram.com/${insta}`;
  const face = [...h.matchAll(/facebook\.com\/([a-z0-9.\-]{3,60})\b/gi)].map((m) => m[1]!).find((u) => !/^(sharer|share|tr|plugins|dialog|profile\.php|v\d)/i.test(u));
  if (face) d.facebook = `https://www.facebook.com/${face}`;
  const link = /linkedin\.com\/(company|in)\/([a-z0-9\-_%]{2,80})/i.exec(h);
  if (link) d.linkedin = `https://www.linkedin.com/${link[1]}/${link[2]}`;
  d.cnpj = [...h.matchAll(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g)].map((m) => digitos(m[0])).find(cnpjValido);
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v)) as DadosSite;
}

export async function lerSite(endereco: string): Promise<DadosSite> {
  const inicio = await baixarPagina(endereco);
  const dados = extrairContatos(inicio.html);
  if (!dados.email || !dados.cnpj) {
    const contato = /href=["']([^"'#]{1,300}(?:contato|contact|fale-conosco)[^"'#]{0,100})["']/i.exec(inicio.html)?.[1];
    if (contato && !/^(mailto|tel|javascript):/i.test(contato)) {
      const url = new URL(contato, inicio.url);
      if (url.hostname === new URL(inicio.url).hostname) {
        const extra = await baixarPagina(url.href).catch(() => null);
        if (extra) return { ...extrairContatos(extra.html), ...dados };
      }
    }
  }
  return dados;
}
