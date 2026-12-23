# GChat-auth

Authentication for anonymous posting on GChat.

GChat-auth uses BBS credentials to let users obtain authorization from an issuer and post through unlinkable personas. A server verifies that each persona belongs to a valid credential holder without learning a credential identifier.

**This project is a prototype.** Microsoft labels its [bbs-node-reference](https://github.com/microsoft/bbs-node-reference) implementation unsuitable for production, including because it lacks side-channel hardening.

## Install

Use Node.js 24 and install dependencies, including development dependencies:

```sh
npm ci
npm run build
```

The build compiles the pinned Microsoft BBS library without running its demo. Run the integration tests with:

```sh
npm test
```

## Usage

```mermaid
sequenceDiagram
    actor User
    participant Issuer
    participant Forum as Forum server

    User->>Issuer: Authenticate and request credential: issueCredential(secretKey)
    Issuer-->>User: Credential, delivered privately
    Note over User: createUser(publicKey, credential, forum), then createPersona()
    User->>Forum: Request challenge: challenge()
    Forum-->>User: Single-use challenge
    Note over User: authorizePost(persona, challenge, post)
    User->>Forum: Submit post and authorization
    Forum->>Forum: verifyPost(post, authorization)
    Forum-->>User: Accept with persona ID or reject
```

```js
import { createIssuer } from './build/issuer.js';
import { createUser } from './build/user.js';
import { createServer } from './build/server.js';

const issuer = createIssuer();
const user = createUser();
const server = createServer();
const forum = 'https://forum.example';

async function example() {
  // Generate once and store the issuer secret key securely.
  const { secretKey, publicKey } = await issuer.generateIssuer();

  // Authenticate applicants with your chosen method before issuing.
  const credential = await issuer.issueCredential(secretKey);

  // Deliver the credential privately. Keep credentials and private keys local.
  const postingUser = user.createUser(publicKey, credential, forum);
  const alice = postingUser.createPersona();
  const bob = postingUser.createPersona();

  // Keep this server instance across requests.
  const forumServer = server.createServer(publicKey, forum);
  for (const persona of [alice, bob, alice]) {
    const challenge = forumServer.challenge();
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

## API

The package exports `createIssuer`, `createUser`, and `createServer` from `build/index.js`. Each factory accepts an optional provider. See [Replacing BBS](#replacing-bbs).

### Issuer

Use the issuer API to create the issuer key pair and issue credentials after authenticating applicants with your chosen method.

- `createIssuer().generateIssuer()` returns `{ secretKey, publicKey }`.
- `createIssuer().issueCredential(secretKey)` returns a credential.

### User

Use the user API to create forum-specific users, create unlinkable personas, and authorize posts.

- `createUser().createUser(publicKey, credential, forum)` creates a user for a forum.
- `user.createPersona()` creates a persona with an Ed25519 key pair.
- `user.authorizePost(persona, challenge, post)` creates an authorization for the exact post string and challenge.

### Server

Use the server API to issue single-use challenges and verify authorized posts.

- `createServer().createServer(publicKey, forum)` creates a verifier for a forum.
- `server.challenge()` creates a challenge.
- `server.verifyPost(post, authorization)` returns the persona ID on success, or `null` on failure.

## Security

- The issuer signs one random hidden message. Each authorization includes a randomized proof of membership and an Ed25519 signature over the same versioned forum, persona ID, challenge, and post. No credential identifier is disclosed. Reusing a persona intentionally links posts; use new personas across forums.
- This proves possession, not identity or non-transferability. Credentials are bearer secrets with no individual revocation or expiry. The issuer can issue more credentials. A valid credential and its persona private key are sufficient. Do not log credentials or send them to the forum.
- Network addresses, cookies, timing, writing style, and per-user issuer keys can still link personas. Keep issuer login sessions separate from posting. Tests check randomization and binding, not a formal anonymity guarantee.
- Challenges expire in two minutes, are single-use, and are local to one server instance. Each instance allows up to 10,000 outstanding challenges. Route requests to the issuing instance or implement shared atomic consumption before scaling. Rate-limit endpoints, cap request sizes, and use TLS.

### Replacing BBS

Each factory accepts an optional `AuthProvider`; pass the same provider implementation to the roles that need it, or replace `reference.js` to change the default. The forum code does not import BBS types. Provider methods may be synchronous or asynchronous:

- `generateIssuer()` returns `{ secretKey, publicKey }`.
- `issueCredential(secretKey)` returns a private credential.
- `prove(publicKey, credential, context)` returns a fresh JSON-safe proof, hiding all credential messages and binding the exact context `Buffer` as the presentation header.
- `verify(publicKey, proof, context)` returns `true` only for a valid proof under that key and context. Throw or return `false` on failure.

Keys and credentials are opaque to the wrapper. Keep the same suite, encodings, message mapping, and headers for interoperability, or plan credential reissuance when migrating. Run the integration tests with the replacement provider before deployment.

## Contributing

No contribution guidelines are currently documented.

## License

No license is currently declared in this repository.
