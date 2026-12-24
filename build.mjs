import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { dirname, join } from 'node:path';

const bbsRoot = dirname(fileURLToPath(import.meta.resolve('bbs-node-reference/package.json')));
const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
const output = join(import.meta.dirname, 'build');

function compile(...args) {
  execFileSync(process.execPath, [tsc, ...args], {
    cwd: import.meta.dirname,
    stdio: 'inherit',
  });
}

rmSync(output, { recursive: true, force: true });

// TypeScript skips dependencies under node_modules unless listed as inputs.
const modules = ['bbs', 'utils', 'math', 'ciphersuite'];
const sources = modules.map(name => join(bbsRoot, `src/${name}.ts`));
compile('--noCheck', '--declaration', '--target', 'es2020', '--module', 'esnext',
  '--rootDir', join(bbsRoot, 'src'), '--outDir', 'build/bbs', ...sources);
copyFileSync(join(bbsRoot, 'LICENSE'), join(output, 'bbs/LICENSE'));
// Node ESM requires explicit extensions on the reference source's sibling imports.
for (const name of modules) {
  for (const extension of ['js', 'd.ts']) {
    const file = join(output, 'bbs', `${name}.${extension}`);
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, text.replace(/from (['"])(\.\/\w+)\1/g, 'from $1$2.js$1'));
  }
}
compile('--project', 'tsconfig.json', '--declaration');
