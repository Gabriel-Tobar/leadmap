// Monta a versão da Vercel: um arquivo só para o servidor e os arquivos de aparência na rede de distribuição.
import fs from 'node:fs';
import { build } from 'esbuild';
const saida = '.vercel/output', funcao = `${saida}/functions/index.func`;
fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(funcao, { recursive: true });
fs.cpSync('public', `${saida}/static`, { recursive: true });
await build({
  entryPoints: ['src/vercel.ts'], outfile: `${funcao}/index.mjs`, bundle: true, platform: 'node', target: 'node22', format: 'esm', sourcemap: 'inline', sourcesContent: false,
  external: ['@electric-sql/pglite', '@fastify/static', 'pg-native'], logLevel: 'warning',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); const __filename = import.meta.filename, __dirname = import.meta.dirname;" },
});
const gravar = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2));
gravar(`${funcao}/.vc-config.json`, { runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 300, regions: ['gru1'] });
gravar(`${saida}/config.json`, { version: 3, routes: [
  { src: '/publico/(.*)', headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' }, continue: true },
  { handle: 'filesystem' }, { src: '/(.*)', dest: '/index' },
] });
console.log(`Servidor: ${Math.round(fs.statSync(`${funcao}/index.mjs`).size / 1024)} KB`);
