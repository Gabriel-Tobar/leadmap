// Confere a conexão com o banco do .env e se o usuário do sistema está limitado ao que precisa.
import { todos, um, fecharBanco } from '../src/dados/banco.ts';

const t = Date.now();
console.log(await um('SELECT current_user AS usuario, current_schema() AS esquema'), `${Date.now() - t} ms`);
console.log('etiquetas:', (await todos('SELECT e.nome, c.nome AS coluna FROM etiquetas e JOIN colunas c ON c.id = e.coluna_id ORDER BY e.id')).map((x) => `${x.nome} > ${x.coluna}`).join(', '));
for (const [nome, sql] of [['criar tabela', 'CREATE TABLE leadmap.x (a int)'], ['ler usuários do Supabase', 'SELECT * FROM auth.users'], ['criar em public', 'CREATE TABLE public.x (a int)'], ['mudar estrutura', 'ALTER TABLE leads ADD COLUMN x int']]) {
  console.log(`${nome}:`, await todos(sql).then(() => 'PERMITIDO (revise as permissões)', (e) => `negado (${e.code})`));
}
await fecharBanco();
