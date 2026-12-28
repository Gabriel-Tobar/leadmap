# LeadMap

No ar em https://leadmap-alpha.vercel.app. Cada envio para a `main` publica sozinho.

Busca de empresas e CRM para quem vende sites. Roda na Vercel, com banco Postgres no Supabase.

## Como os leads andam

1. **Buscar leads** consulta as fontes ligadas e aplica os filtros. Tudo o que é encontrado fica em **Leads recentes**.
2. Escolher uma **etiqueta** põe o lead no **CRM**, na coluna ligada a ela. A ligação se edita em Configurações, Etiquetas.
3. **Relatórios** compara o período escolhido com o anterior de mesma duração.

Dono e segundo número vêm da Receita Federal. "Sem site" quer dizer que nenhuma fonte ligada encontrou um site.
Com "Telefone" marcado, a busca na Receita pula MEI e empresário individual, porque ela quase nunca mostra o telefone deles.

## Como é feito

- **Servidor:** TypeScript no Node.js com Fastify. Regras, telas e integrações ficam nele, em `src/`.
- **Navegador:** recebe as páginas prontas. Em `public/publico/js` há só arrastar, mapa, animação e salvamento automático.
- **Banco:** Postgres. As tabelas estão em `banco/`, no esquema `leadmap`, fora da API pública do Supabase.

| Pasta | O que tem |
|---|---|
| `src/telas` | HTML de cada página |
| `src/rotas` | Endereços das páginas e da API |
| `src/dados` | Banco, configurações e leads |
| `src/integracoes` | Receita Federal, OpenStreetMap, Google Maps, SerpApi, Foursquare, HERE, TomTom, sites, Hunter e webhook |
| `src/servicos` | Busca, relatórios, pontuação, cópias, planilhas |
| `src/seguranca` | Acesso, sessão, cifra e proteção das requisições |
| `scripts` | Montagem para a Vercel, ícones, acesso e conferência do banco |

## Segurança

- Só um e-mail e uma senha entram. O sistema guarda apenas o hash (scrypt) dos dois juntos, na variável `LEADMAP_ACESSO`. Cinco erros em 15 minutos bloqueiam aquele endereço.
- As chaves de integração e as cópias são cifradas (AES-256-GCM) com `LEADMAP_CHAVE` antes de ir para o banco. **Se essa variável for perdida ou trocada, elas não abrem mais.**
- O sistema entra no banco com um usuário próprio, que só lê e grava as tabelas dele.
- Nada disso fica no repositório: os valores ficam no `.env` deste computador e nas variáveis da Vercel.

Para trocar o acesso: `npm run acesso`, coloque o resultado em `LEADMAP_ACESSO` na Vercel e publique de novo. Todas as sessões abertas se encerram.

## Rodar no computador

Precisa do Node.js 22.18 ou mais novo. Copie `.env.exemplo` para `.env`, preencha, e use `npm install` e `npm start`. Abre em http://127.0.0.1:4780, com os mesmos dados da versão online.

`npm run dev` reinicia a cada mudança. `npm run check` confere os tipos. `npm test` roda os testes em um Postgres temporário, sem tocar no banco real.

## Publicar

Cada envio ao ramo `main` publica na Vercel. `npm run build` monta o servidor em `.vercel/output`.

## Webhook

Envia `POST` com `{ evento, enviado_em, dados }` nos eventos `lead.criado` e `lead.movido`.
Com segredo definido, `X-LeadMap-Assinatura` traz o HMAC-SHA256 do corpo, em hexadecimal.
