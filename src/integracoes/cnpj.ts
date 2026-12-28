import { AGENTE } from '../ambiente.ts';
import { cnpjValido, digitos } from '../servicos/formatos.ts';
import { ErroUsuario, pedirJson } from './tipos.ts';

interface Resposta {
  cnpj: string; razao_social: string; nome_fantasia?: string; cnae_fiscal_descricao?: string; descricao_situacao_cadastral?: string;
  ddd_telefone_1?: string; email?: string | null; descricao_tipo_de_logradouro?: string; logradouro?: string; numero?: string; bairro?: string; municipio?: string; uf?: string; cep?: string;
  qsa?: { nome_socio: string; qualificacao_socio?: string }[];
}
export const titulo = (s?: string | null) => s ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (Da|De|Do|Das|Dos|E) /g, (m) => m.toLowerCase()) : null;

/** Dados públicos da Receita Federal, pela BrasilAPI. */
export async function consultarCnpj(cnpj: string) {
  if (!cnpjValido(cnpj)) throw new ErroUsuario('Esse CNPJ não é válido. Confira os números.');
  const r = await pedirJson<Resposta>(`https://brasilapi.com.br/api/cnpj/v1/${digitos(cnpj)}`, { headers: { 'User-Agent': AGENTE } }, 'A consulta de CNPJ')
    .catch((e: Error) => { throw e.message.includes('404') ? new ErroUsuario('Esse CNPJ não foi encontrado na Receita Federal.') : e; });
  return {
    situacao: r.descricao_situacao_cadastral ?? '',
    dados: {
      nome: titulo(r.nome_fantasia) || titulo(r.razao_social) || 'Sem nome', razao_social: r.razao_social, cnpj: digitos(cnpj),
      categoria: r.cnae_fiscal_descricao ?? null, telefone: r.ddd_telefone_1 || null, email: r.email?.toLowerCase() || null,
      contato: titulo(r.qsa?.[0]?.nome_socio), cargo: r.qsa?.[0]?.qualificacao_socio ?? null,
      endereco: titulo([[r.descricao_tipo_de_logradouro, r.logradouro].filter(Boolean).join(' '), r.numero].filter(Boolean).join(', ')) || null,
      bairro: titulo(r.bairro), cidade: titulo(r.municipio), uf: r.uf ?? null, cep: r.cep ?? null,
    },
  };
}
