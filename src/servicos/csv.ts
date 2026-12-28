import { semAcento } from './formatos.ts';

export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, '');
  const primeira = t.slice(0, t.search(/\r?\n|$/));
  const sep = [';', ',', '\t'].map((s) => [s, primeira.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const linhas: string[][] = [];
  let linha: string[] = [], campo = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c;
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((v) => v.trim()));
}

const NOMES: Record<string, string[]> = {
  nome: ['nome', 'empresa', 'nome da empresa', 'name', 'razao', 'negocio', 'lead'], contato: ['contato', 'responsavel', 'pessoa', 'dono', 'nome do dono'], cargo: ['cargo'],
  telefone: ['telefone', 'fone', 'phone', 'tel'], telefone2: ['telefone 2', 'segundo telefone', 'segundo numero', 'telefone2'], whatsapp: ['whatsapp', 'whats', 'celular'], email: ['email', 'e-mail'], site: ['site', 'website', 'url'],
  instagram: ['instagram', 'insta'], cnpj: ['cnpj'], razao_social: ['razao social'], categoria: ['categoria', 'segmento', 'ramo'], endereco: ['endereco', 'rua', 'address'],
  bairro: ['bairro'], cidade: ['cidade', 'municipio', 'city'], uf: ['uf', 'estado'], cep: ['cep'], valor: ['valor'], observacoes: ['observacoes', 'obs', 'notas'],
};
export const colunaDoCsv = (titulo: string): string | null => Object.entries(NOMES).find(([, n]) => n.includes(semAcento(titulo)))?.[0] ?? null;

/** Uma célula que começa com =, +, - ou @ pode virar fórmula no Excel; o apóstrofo impede isso. */
export function escreverCsv(linhas: (string | number | null)[][]): string {
  return `\ufeff${linhas.map((l) => l.map((v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n')}`;
}
