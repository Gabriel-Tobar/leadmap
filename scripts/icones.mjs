// Copia para o código só os ícones usados, para o servidor não depender da pasta de ícones.
import fs from 'node:fs';
const fontes = ['src/telas', 'src/dados'].flatMap((d) => fs.readdirSync(d).filter((f) => f !== 'icones.ts').map((f) => fs.readFileSync(`${d}/${f}`, 'utf8'))).join('\n');
const pasta = 'node_modules/@phosphor-icons/core/assets/regular', existem = new Set(fs.readdirSync(pasta).map((f) => f.slice(0, -4)));
// Todo texto entre aspas que seja nome de ícone entra: cobre também os nomes que passam por variáveis.
const nomes = [...new Set([...fontes.matchAll(/'([a-z][a-z-]*)'/g)].map((m) => m[1]))].filter((n) => existem.has(n)).sort();
const corpo = nomes.map((n) => `  '${n}': '${/<svg[^>]*>(.*)<\/svg>/s.exec(fs.readFileSync(`${pasta}/${n}.svg`, 'utf8'))[1]}',`).join('\n');
fs.writeFileSync('src/telas/icones.ts', `// Gerado por npm run icones a partir do Phosphor Icons (licença MIT).\nexport const ICONES: Record<string, string> = {\n${corpo}\n};\n`);
console.log(`${nomes.length} ícones`);
