import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../api/src');
const findings = [];
let checked = 0;

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
      const source = await readFile(file, 'utf8');
      for (const match of source.matchAll(/\$(?:queryRaw|executeRaw)(?:Unsafe)?\b|\bPrisma\.raw\b/g)) {
        const tail = source.slice(match.index + match[0].length).trimStart();
        if (/Unsafe|Prisma\.raw/.test(match[0]) || !tail.startsWith(String.fromCharCode(96))) {
          findings.push(file + ':' + (source.slice(0, match.index).split('\n').length));
        } else {
          checked++;
        }
      }
    }
  }
}

await walk(root);
if (findings.length) {
  console.error('SQL requer revisão: ' + findings.join('\n'));
  process.exitCode = 1;
} else {
  console.log(checked + ' consultas SQL manuais usam templates parametrizados; nenhuma API raw insegura detectada.');
}
