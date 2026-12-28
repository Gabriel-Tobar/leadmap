export const digitos = (v: string | null | undefined): string => (v ?? '').replace(/\D/g, '');

/** Telefone brasileiro sem o 55, ou null quando não dá para confiar (000000, 2345-6789, 9000-0000). */
export function telefoneBr(v: string | null | undefined): string | null {
  let d = digitos(v);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.replace(/^0+/, '');
  if (!/^[1-9]{2}\d{8,9}$/.test(d)) return null;
  const fim = d.slice(-8);
  if (new Set(fim).size <= 2 || '0123456789 9876543210'.includes(fim)) return null;
  // Cadastro antigo de celular, de antes do nono dígito.
  return d.length === 10 && /[6-9]/.test(d[2]!) ? `${d.slice(0, 2)}9${d.slice(2)}` : d;
}

export function formatarTelefone(v: string | null | undefined): string {
  const primeiro = (v ?? '').split(/[;/]/)[0]!.trim();
  const d = telefoneBr(primeiro);
  if (!d) return primeiro;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

/** Para dados vindos de fora: número real formatado, central (0800, 4004) como veio, ou nada. */
export function telefoneDeFonte(v: string | null | undefined): string | null {
  const s = formatarTelefone(v);
  return telefoneBr(s) || /^(0800|0300|[34]00\d)/.test(digitos(s)) ? s : null;
}

/** Só celular recebe WhatsApp por padrão; fixo só entra se a pessoa preencher o campo WhatsApp. */
export function linkWhatsapp(l: { whatsapp: string | null; telefone: string | null }, texto = ''): string | null {
  const d = telefoneBr(l.whatsapp) ?? (() => { const t = telefoneBr(l.telefone); return t?.length === 11 ? t : null; })();
  return d ? `https://wa.me/55${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}` : null;
}

export function lerValor(v: unknown): number {
  if (typeof v === 'number') return Math.max(0, Math.round(v * 100));
  let s = String(v ?? '').replace(/[^\d.,]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.min(Math.round(n * 100), 1e13) : 0;
}
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const reais = (centavos: number): string => moeda.format(centavos / 100);
export const numero = (n: number): string => n.toLocaleString('pt-BR');

export function enderecoSite(v: string | null | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) && !/^[\w.-]+:\d/.test(s) ? s : `https://${s}`);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}
export function dominio(v: string | null | undefined): string {
  const u = enderecoSite(v);
  return u ? new URL(u).hostname.replace(/^www\./, '') : '';
}

export function cnpjValido(v: string): boolean {
  const c = digitos(v);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0, p = n - 7; i < n; i++, p = p === 2 ? 9 : p - 1) soma += Number(c[i]) * p;
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digito(12) === Number(c[12]) && digito(13) === Number(c[13]);
}
export function formatarCnpj(v: string | null | undefined): string {
  const c = digitos(v);
  return c.length === 14 ? c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : (v ?? '');
}

/** Data e hora locais no formato do campo datetime-local (AAAA-MM-DDTHH:MM). */
export function localIso(d = new Date()): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.floor((agora - Date.parse(iso)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 60 * 24) return `há ${Math.floor(min / 60)} h`;
  const dias = Math.floor(min / 1440);
  if (dias === 1) return 'ontem';
  if (dias < 30) return `há ${dias} dias`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function quando(local: string | null, agora = localIso()): { texto: string; atrasada: boolean } {
  if (!local) return { texto: 'Sem data', atrasada: false };
  const [dia, hora = ''] = local.split('T') as [string, string?];
  const diff = Math.round((Date.parse(dia) - Date.parse(agora.slice(0, 10))) / 86400000);
  const nome = diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem'
    : new Date(`${dia}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
  return { texto: hora ? `${nome}, ${hora}` : nome, atrasada: hora ? local < agora : dia < agora.slice(0, 10) };
}
export const semAcento = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
