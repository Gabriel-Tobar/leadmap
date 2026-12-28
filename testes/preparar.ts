// Variáveis de mentira para os testes que não ligam o servidor.
Object.assign(process.env, { LEADMAP_BANCO: 'teste', LEADMAP_CHAVE: 'ef'.repeat(32), LEADMAP_ACESSO: `${'0'.repeat(32)}:${'0'.repeat(128)}` });
