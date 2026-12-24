import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const consumer = `
import { createIssuer, createUser, createServer } from 'gchat-auth';

const issuer = createIssuer();
const { secretKey, publicKey } = await issuer.generateIssuer();
const credential = await issuer.issueCredential(secretKey);
const user = createUser().createUser(publicKey, credential, 'example.org');
const server = createServer().createServer(publicKey, 'example.org');
const persona = user.createPersona();
const request = await user.attestPost(persona, server.challenge(), 'hello');
if (await server.verifyPost('hello', request) !== persona.id) throw Error('Verification failed');
`;

function checkConsumer(cwd, spec) {
  mkdirSync(cwd);
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  writeFileSync(join(cwd, 'index.ts'), consumer);
  execFileSync('npm', ['install', '--no-audit', '--no-fund', spec], { cwd });
  execFileSync(process.execPath, [tsc, '--strict', '--module', 'NodeNext', '--target', 'ES2022', 'index.ts'], { cwd });
  execFileSync(process.execPath, ['index.js'], { cwd });
}

function copySource(cwd) {
  for (const file of ['package.json', 'package-lock.json', '.npmrc', '.gitignore', 'build.mjs', 'tsconfig.json', 'src']) {
    cpSync(join(import.meta.dirname, file), join(cwd, file), { recursive: true });
  }
}

test('external TypeScript ESM consumers', async t => {
  const root = mkdtempSync(join(tmpdir(), 'gchat-auth-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  await t.test('tarball built with hoisted dependencies', () => {
    const cwd = mkdtempSync(join(import.meta.dirname, '.hoisted-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    copySource(cwd);
    execFileSync('npm', ['pack', '--silent', '--pack-destination', root], { cwd });
    const filename = readdirSync(root).find(file => file.endsWith('.tgz'));
    checkConsumer(join(root, 'tarball'), join(root, filename));
  });

  await t.test('Git checkout without build artifacts', () => {
    const cwd = join(root, 'source');
    mkdirSync(cwd);
    copySource(cwd);
    const git = (...args) => execFileSync('git', args, { cwd });
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'fixture');
    checkConsumer(join(root, 'git'), `git+${pathToFileURL(cwd)}`);
  });
});
