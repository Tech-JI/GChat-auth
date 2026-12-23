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
  const holder = auth.user.createHolder(publicKey, credential, forum);
  const verifier = auth.server.createVerifier(publicKey, forum);
  return { publicKey, credential, holder, verifier, persona: holder.createPersona() };
}

test('one credential, independent personas and fresh presentations', async () => {
  const { holder, verifier, persona } = await setup();
  const other = holder.createPersona();
  assert.notEqual(persona.id, other.id);
  const token = verifier.challenge();
  const a = await holder.authorizePost(persona, token, post);
  const b = await holder.authorizePost(persona, token, post);
  assert.notEqual(a.proof, b.proof);
  assert.deepEqual(Object.keys(a).sort(), ['challenge', 'id', 'proof', 'signature']);
  assert.equal(await verifier.verifyPost(post, JSON.parse(JSON.stringify(a))), persona.id);
  assert.equal(await verifier.verifyPost(post, b), null);
  for (const p of [other, persona]) {
    const request = await holder.authorizePost(p, verifier.challenge(), post);
    assert.equal(await verifier.verifyPost(post, request), p.id);
  }
});

test('binds proof to persona, challenge and post; consumes once under contention', async () => {
  const { holder, verifier, persona } = await setup();
  const token = verifier.challenge();
  const a = await holder.authorizePost(persona, token, post);
  assert.equal(await verifier.verifyPost('edited', a), null);
  assert.equal(await verifier.verifyPost(post, null), null);
  assert.equal(await verifier.verifyPost(post, { ...a, proof: 'bad' }), null);
  assert.equal(await verifier.verifyPost(post, { ...a, signature: 'A'.repeat(86) }), null);
  for (const [p, t, text] of [[holder.createPersona(), token, post], [persona, verifier.challenge(), post], [persona, token, 'edited']]) {
    const other = await holder.authorizePost(p, t, text);
    assert.equal(await verifier.verifyPost(text, { ...other, proof: a.proof }), null);
  }
  const results = await Promise.all([verifier.verifyPost(post, a), verifier.verifyPost(post, a)]);
  assert.deepEqual(results.sort(), [persona.id, null].sort());
});

test('rejects wrong issuer, wrong forum and invalid credentials', async () => {
  const { publicKey, credential, holder, persona } = await setup();
  const other = await auth.issuer.generateIssuer();
  for (const verifier of [auth.server.createVerifier(other.publicKey, forum), auth.server.createVerifier(publicKey, 'elsewhere')]) {
    const request = await holder.authorizePost(persona, verifier.challenge(), post);
    assert.equal(await verifier.verifyPost(post, request), null);
  }
  const invalid = auth.user.createHolder(publicKey, { ...credential, message: 'A'.repeat(43) }, forum);
  await assert.rejects(invalid.authorizePost(persona, 'nonce', post));
});

test('provider can be replaced and must explicitly accept', async () => {
  const provider = { ...referenceProvider, prove: () => 'opaque', verify: () => false };
  const holder = createUser(provider).createHolder('pk', {}, forum);
  const verifier = createServer(provider).createVerifier('pk', forum);
  const request = await holder.authorizePost(holder.createPersona(), verifier.challenge(), post);
  assert.equal(request.proof, 'opaque');
  assert.equal(await verifier.verifyPost(post, request), null);
});
