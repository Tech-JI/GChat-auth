import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const bbsRoot = dirname(require.resolve('bbs-node-reference/package.json'));
const output = join(import.meta.dirname, 'build');

function compile(...args) {
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), ...args], {
    cwd: import.meta.dirname,
    stdio: 'inherit',
  });
}

rmSync(output, { recursive: true, force: true });
compile('--project', 'tsconfig.json', '--declaration');

// TypeScript skips dependencies under node_modules unless listed as inputs.
const sources = ['bbs', 'utils', 'math', 'ciphersuite'].map(name => join(bbsRoot, `src/${name}.ts`));
compile('--noCheck', '--target', 'es2020', '--module', 'commonjs',
  '--rootDir', join(bbsRoot, 'src'), '--outDir', 'build/bbs', ...sources);
copyFileSync(join(bbsRoot, 'LICENSE'), join(output, 'bbs/LICENSE'));
writeFileSync(join(output, 'bbs/package.json'), '{"type":"commonjs"}\n');
