# GChat-auth

Authentication for anonymous posting on GChat.

Uses BBS signature to provide anonymous posting on GChat. Users initially autheicate and obtain a credential from the issuer. The user can use the credential to generate unlimited uncorrelated persona to post on the server. The server verifies that the persona belongs to a valid credential holder and allows the user to post.

## Security

**Prototype only.** Microsoft labels [bbs-node-reference](https://github.com/microsoft/bbs-node-reference) unsuitable for production, including lack of side-channel hardening.

## Install

Use Node 24 and `npm ci` (including dev dependencies). `npm run build` compiles the pinned Microsoft BBS library without running its demo. `npm test` rebuilds and runs the integration tests.

## Example

In real deployments these three roles run separately. Use the same trusted issuer public key for the whole anonymity set. Never accept it from the post request.

```js
import { createIssuer } from './build/issuer.js';
import { createUser } from './build/user.js';
import { createServer } from './build/server.js';

const issuer = createIssuer();
const user = createUser();
const server = createServer();
const forum = 'https://forum.example';

async function example() {
  // Issuer: generate once and store securely. Authenticate each applicant
  // with your chosen method before calling issueCredential.
  const { secretKey, publicKey } = await issuer.generateIssuer();
  const credential = await issuer.issueCredential(secretKey);

  // User: receive the credential privately. Keep it and private keys local.
  const postingUser = user.createUser(publicKey, credential, forum);
  const alice = postingUser.createPersona();
  const bob = postingUser.createPersona();

  // Server: keep this instance across requests, not one per submission.
  const forumServer = server.createServer(publicKey, forum);
  for (const persona of [alice, bob, alice]) {
    const challenge = forumServer.challenge(); // send to the user
    const post = JSON.stringify({ thread: 123, body: 'Hello' });
    const authorization = await postingUser.authorizePost(persona, challenge, post);
    // Send only post and authorization to the server.
    const id = await forumServer.verifyPost(post, authorization);
    if (id === null) throw new Error('Unauthorized');
    console.log('Accepted post by', id);
  }
}
example().catch(console.error);
```

Each role uses its own factory: `createIssuer()`, `createUser()`, and
`createServer()`. They can be configured independently in their respective
processes.


Sign the exact string the server will process, including all relevant fields such as thread and attachment digests. Store the returned ID as author. Persona IDs are base64url Ed25519 public keys. For persistent personas, securely store the private `KeyObject` using Node's encrypted PKCS#8 export and restore with `crypto.createPrivateKey`; JSON alone cannot preserve it.

## Guarantees and limits

- The issuer signs one random hidden message. Every authorization includes a randomized proof of membership and an Ed25519 signature over the same versioned forum, persona ID, challenge and post. No credential identifier is disclosed. Reusing a persona intentionally links posts. Use new personas across forums.
- This proves possession, not identity or non-transferability. Credentials are bearer secrets with no individual revocation or expiry. The issuer can issue more credentials. Any valid credential plus the persona private key suffices. Do not log credentials or send them to the forum.
- Network addresses, cookies, timing, writing style and per-user issuer keys can still link personas. Keep issuer login sessions separate from posting. Tests check randomization and binding, not a formal anonymity guarantee.
- Challenges expire in two minutes, are single-use and local to one server (10,000 outstanding). Route requests to the issuing instance or implement shared atomic consumption before scaling. Rate-limit endpoints, cap request sizes and use TLS.

## Replacing BBS

Each factory accepts an optional `AuthProvider`; pass the same provider implementation to the roles that need it, or replace `reference.js` to change the default. The forum code doesn't import BBS types. Provider methods may be synchronous or async:

- `generateIssuer()` returns `{ secretKey, publicKey }`.
- `issueCredential(secretKey)` returns a private credential.
- `prove(publicKey, credential, context)` returns a fresh JSON-safe proof, hiding all credential messages and binding the exact context Buffer as presentation header.
- `verify(publicKey, proof, context)` returns `true` only for a valid proof under that key and context. Throw or return `false` on failure.

Keys and credentials are opaque to the wrapper. Keep the same suite, encodings, message mapping and headers for interoperability, or plan credential reissuance when migrating. Run the integration tests with the replacement provider before deployment.
