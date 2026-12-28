<div align="center">

# LeadMap

**Encontre empresas que ainda não têm site e acompanhe cada uma até o fechamento.**

Busca de leads e CRM em um só lugar, para quem vende sites.

![TypeScript](https://img.shields.io/badge/TypeScript-6d35d8?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.18+-6d35d8?style=flat-square&logo=nodedotjs&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-6d35d8?style=flat-square&logo=fastify&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-Supabase-6d35d8?style=flat-square&logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-6d35d8?style=flat-square&logo=vercel&logoColor=white)

</div>

## O problema

Quem cria sites costuma gastar mais tempo procurando cliente do que trabalhando: abre o mapa, anota na planilha, caça o telefone. O LeadMap junta essas etapas. Você escolhe o nicho e a cidade, e ele traz as empresas, os contatos e um funil para acompanhar a conversa.

## O que ele faz

| | |
|---|---|
| **Busca** | Procura empresas por nicho, cidade e raio, com filtro para quem não tem site |
| **Mapa** | Mostra no mapa os resultados que têm localização |
| **Ficha do lead** | Reúne dono, telefones, Instagram, CNPJ e histórico, quando as fontes informam |
| **Pontuação** | Dá uma nota de 0 a 100 conforme o perfil de cliente que você definiu |
| **CRM** | Quadro de arrastar, do primeiro contato até a venda |
| **Tarefas** | Lembra de ligações, propostas e reuniões |
| **Relatórios** | Compara o período escolhido com o anterior e explica cada número |
| **Aparência** | Tema claro ou escuro, com cor e logo próprios |

## Veja funcionando

<div align="center">

<a href="docs/leadmap.mp4"><img src="docs/previa.webp" width="880" alt="Prévia do LeadMap: busca por nicho e cidade, leads no mapa, CRM e relatórios"></a>

**[Assistir ao vídeo completo, com som (1 min 21 s)](docs/leadmap.mp4)**

<sub>As empresas, os contatos e os valores do vídeo são fictícios. Mapa: © colaboradores do OpenStreetMap.</sub>

</div>

## Como um lead anda

1. **Buscar leads** consulta as fontes ligadas e aplica os filtros. Tudo o que é encontrado fica em **Leads recentes**.
2. Escolher uma **etiqueta** põe o lead no **CRM**, na coluna ligada a ela. A ligação se edita em Configurações, Etiquetas.
3. **Relatórios** compara o período escolhido com o anterior de mesma duração.

Dono e segundo número vêm da Receita Federal. "Sem site" quer dizer que nenhuma fonte ligada encontrou um site.
Com "Telefone" marcado, a busca na Receita pula MEI e empresário individual, porque ela quase nunca mostra o telefone deles.

## Fontes de dados

| Sem chave | Com chave da sua conta |
|---|---|
| Receita Federal, OpenStreetMap, consulta de CNPJ e leitura do site da empresa | Google Maps, SerpApi, Foursquare, HERE, TomTom e Hunter |

## Como é feito

- **Servidor:** TypeScript no Node.js com Fastify. Regras, telas e integrações ficam nele, em `src/`.
- **Navegador:** recebe as páginas prontas, sem framework. Em `public/publico/js` há só arrastar, mapa, animação e salvamento automático.
- **Banco:** Postgres. As tabelas estão em `banco/`, no esquema `leadmap`, fora da API pública do Supabase.

<details>
<summary><b>Organização das pastas</b></summary>

| Pasta | O que tem |
|---|---|
| `src/telas` | HTML de cada página |
| `src/rotas` | Endereços das páginas e da API |
| `src/dados` | Banco, configurações e leads |
| `src/integracoes` | Uma integração por arquivo, mais o webhook |
| `src/servicos` | Busca, relatórios, pontuação, cópias, planilhas |
| `src/seguranca` | Acesso, sessão, cifra e proteção das requisições |
| `scripts` | Montagem para a Vercel, ícones, acesso e conferência do banco |
| `testes` | Testes das regras, da busca e do servidor |

</details>

## Segurança

- Só um e-mail e uma senha entram. O sistema guarda apenas o hash (scrypt) dos dois juntos, na variável `LEADMAP_ACESSO`. Cinco erros em 15 minutos bloqueiam aquele endereço.
- As chaves de integração e as cópias são cifradas (AES-256-GCM) com `LEADMAP_CHAVE` antes de ir para o banco. **Se essa variável for perdida ou trocada, elas não abrem mais.**
- O sistema entra no banco com um usuário próprio, que só lê e grava as tabelas dele.
- Nenhum segredo fica no repositório: os valores ficam no `.env` local e nas variáveis da Vercel.

## Rodar no computador

Precisa do Node.js 22.18 ou mais novo e de um banco Postgres.

1. Aplique no banco `banco/001_estrutura.sql` e depois `banco/002_acesso.sql`.
2. Defina a senha do usuário criado: `ALTER ROLE leadmap PASSWORD 'sua-senha';`
3. Instale, preencha o `.env` e inicie:

```bash
npm install
cp .env.exemplo .env   # preencha as três variáveis
npm start              # http://127.0.0.1:4780
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Reinicia a cada mudança |
| `npm run check` | Confere os tipos |
| `npm test` | Roda os testes em um Postgres temporário, sem tocar no banco real |
| `npm run acesso` | Gera o valor de `LEADMAP_ACESSO` |
| `npm run build` | Monta o servidor em `.vercel/output` |

Cada envio ao ramo `main` publica na Vercel. Para trocar o acesso, gere um novo valor com `npm run acesso`, atualize `LEADMAP_ACESSO` na Vercel e publique de novo. Todas as sessões abertas se encerram.

## Webhook

Envia `POST` com `{ evento, enviado_em, dados }` nos eventos `lead.criado` e `lead.movido`.
Com segredo definido, `X-LeadMap-Assinatura` traz o HMAC-SHA256 do corpo, em hexadecimal.
