import test from 'node:test';
import assert from 'node:assert/strict';
import referenceProvider from './build/reference.js';
import { createIssuer } from './build/issuer.js';
import { createUser } from './build/user.js';
import { createServer } from './build/server.js';

const auth = {
  issuer: createIssuer(),
  user: createUser(),
  server: createServer(),
};
const forum = 'example.org';
const post = 'Hello!';

async function setup() {
  const { secretKey, publicKey } = await auth.issuer.generateIssuer();
  const credential = await auth.issuer.issueCredential(secretKey);
  const user = auth.user.createUser(publicKey, credential, forum);
  const server = auth.server.createServer(publicKey, forum);
  return { publicKey, credential, user, server, persona: user.createPersona() };
}

test('one credential, independent personas and fresh presentations', async () => {
  const { user, server, persona } = await setup();
  const other = user.createPersona();
  assert.notEqual(persona.id, other.id);
  const token = server.challenge();
  const a = await user.authorizePost(persona, token, post);
  const b = await user.authorizePost(persona, token, post);
  assert.notEqual(a.proof, b.proof);
  assert.deepEqual(Object.keys(a).sort(), ['challenge', 'id', 'proof', 'signature']);
  assert.equal(await server.verifyPost(post, JSON.parse(JSON.stringify(a))), persona.id);
  assert.equal(await server.verifyPost(post, b), null);
  for (const p of [other, persona]) {
    const request = await user.authorizePost(p, server.challenge(), post);
    assert.equal(await server.verifyPost(post, request), p.id);
  }
});

test('binds proof to persona, challenge and post; consumes once under contention', async () => {
  const { user, server, persona } = await setup();
  const token = server.challenge();
  const a = await user.authorizePost(persona, token, post);
  assert.equal(await server.verifyPost('edited', a), null);
  assert.equal(await server.verifyPost(post, null), null);
  assert.equal(await server.verifyPost(post, { ...a, proof: 'bad' }), null);
  assert.equal(await server.verifyPost(post, { ...a, signature: 'A'.repeat(86) }), null);
  for (const [p, t, text] of [[user.createPersona(), token, post], [persona, server.challenge(), post], [persona, token, 'edited']]) {
    const other = await user.authorizePost(p, t, text);
    assert.equal(await server.verifyPost(text, { ...other, proof: a.proof }), null);
  }
  const results = await Promise.all([server.verifyPost(post, a), server.verifyPost(post, a)]);
  assert.deepEqual(results.sort(), [persona.id, null].sort());
});

test('rejects wrong issuer, wrong forum and invalid credentials', async () => {
  const { publicKey, credential, user, persona } = await setup();
  const other = await auth.issuer.generateIssuer();
  for (const server of [auth.server.createServer(other.publicKey, forum), auth.server.createServer(publicKey, 'elsewhere')]) {
    const request = await user.authorizePost(persona, server.challenge(), post);
    assert.equal(await server.verifyPost(post, request), null);
  }
  const invalid = auth.user.createUser(publicKey, { ...credential, message: 'A'.repeat(43) }, forum);
  await assert.rejects(invalid.authorizePost(persona, 'nonce', post));
});

test('provider can be replaced and must explicitly accept', async () => {
  const provider = { ...referenceProvider, prove: () => 'opaque', verify: () => false };
  const user = createUser(provider).createUser('pk', {}, forum);
  const server = createServer(provider).createServer('pk', forum);
  const request = await user.authorizePost(user.createPersona(), server.challenge(), post);
  assert.equal(request.proof, 'opaque');
  assert.equal(await server.verifyPost(post, request), null);
});
