# GChat-auth

Authentication for anonymous posting on GChat.

GChat-auth uses BBS credentials to let users obtain credentials from an issuer and post through unlinkable personas. A server verifies that each persona belongs to a valid credential holder without learning a credential identifier.

**This project is a prototype.** Microsoft labels its [bbs-node-reference](https://github.com/microsoft/bbs-node-reference) implementation unsuitable for production, including because it lacks side-channel hardening.

## Install

Use Node.js 24 and install dependencies, including development dependencies:

```sh
npm ci
npm run build
```

The default provider imports Microsoft's BBS implementation through the pinned [Tech-JI packaging fork](https://github.com/Tech-JI/bbs-node-reference). Run the integration tests with:

```sh
npm test
```

## Usage

```mermaid
sequenceDiagram
    actor User
    participant Issuer
    participant Forum as Forum server

    Issuer->>Issuer: createIssuer()
    Forum->>Forum: createServer()
    User->>User: createUser()
    User->>Issuer: Request a credential
    User->>Issuer: Application-defined interactive authentication
    alt Authentication succeeds
        Issuer->>Issuer: issueCredential(secretKey)
        Issuer-->>User: Credential, delivered privately
    else Authentication fails
        break Authentication fails
            Issuer-->>User: Authentication failure
        end
    end
    User->>User: user.createUser(publicKey, credential, forum)
    loop For each persona and post
        User->>User: createPersona()
        User->>Forum: Request challenge
        Forum->>Forum: challenge()
        Forum-->>User: Single-use challenge
        User->>User: attestPost(persona, challenge, post)
        User->>Forum: Submit post and attestation
        Forum->>Forum: verifyPost(post, attestation)
        activate Forum
        alt attestation valid
            Forum-->>Forum: personaID
        else attestation invalid
            Forum-->>Forum: null
        end
        deactivate Forum
        alt verifyPost returns persona ID
            Forum->>Forum: Create post
            Forum-->>User: Accept request
        else verifyPost returns null
            Forum-->>User: Reject request
        end
    end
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
    const attestation = await postingUser.attestPost(persona, challenge, post);

    // Send only post and attestation to the server.
    const id = await forumServer.verifyPost(post, attestation);
    if (id === null) throw new Error('Invalid post attestation');
    console.log('Accepted post by', id);
  }
}

example().catch(console.error);
```

## Security

GChat-auth separates eligibility from identity. An issuer gives an authenticated applicant a credential. The applicant then uses that credential to prove eligibility to a forum without revealing the credential or a credential identifier.

- **What a post proves.** The attestation contains a fresh, randomized proof that the user has a credential issued by the configured issuer. It also contains an Ed25519 signature made with the persona's private key.
- **What the forum checks.** The signature and proof are bound to the exact forum, persona ID, challenge, and post text. Changing any of these values makes verification fail. A successful verification returns the persona ID.
- **Linkability.** Posts made with the same persona have the same persona ID and can be linked. Create a new persona for each forum when you need separation. The protocol does not protect against links through network addresses, cookies, timing, writing style, or other application data. Keep issuer login sessions separate from posting sessions.
- **Credential handling.** Credentials and private keys are bearer secrets. Anyone who obtains both a valid credential and a persona's private key can create valid attestations. Keep them local, do not log them, and never send them to the forum. Credentials do not expire or support individual revocation, and the issuer can issue additional credentials.
- **Challenges and deployment.** Challenges expire after two minutes, are single-use, and are stored in one server instance. Each instance accepts at most 10,000 outstanding challenges. When running multiple instances, route a challenge and its post to the same instance or add shared atomic challenge consumption. Use TLS, rate-limit endpoints, and cap request sizes.

This project is a prototype. The default BBS implementation is Microsoft's reference implementation, which Microsoft says is unsuitable for production and lacks side-channel hardening. The tests cover randomization and binding checks, but they do not establish a formal anonymity or security guarantee.

See [Replacing BBS](#replacing-bbs) for instructions on providing an alternative implementation.

## API

The package exports `createIssuer`, `createUser`, and `createServer` from `build/index.js`. Each factory accepts an optional provider. See [Replacing BBS](#replacing-bbs).

### Issuer

Use the issuer API to create the issuer key pair and issue credentials after authenticating applicants with your chosen method.

- `createIssuer().generateIssuer()` returns `{ secretKey, publicKey }`.
- `createIssuer().issueCredential(secretKey)` returns a credential.

### User

Use the user API to create forum-specific users, create unlinkable personas, and create post attestations.

- `createUser().createUser(publicKey, credential, forum)` creates a user for a forum.
- `user.createPersona()` creates a persona with an Ed25519 key pair.
- `user.attestPost(persona, challenge, post)` returns a `PostAttestation` for the exact post string and challenge.

### Server

Use the server API to issue single-use challenges and verify post attestations.

- `createServer().createServer(publicKey, forum)` creates a verifier for a forum.
- `server.challenge()` creates a challenge.
- `server.verifyPost(post, attestation)` returns the persona ID on success, or `null` on failure.

### Replacing BBS

Each factory accepts an optional provider for the capabilities used by that role: `IssuerProvider` for `createIssuer`, `UserProvider` for `createUser`, and `ServerProvider` for `createServer`. Pass compatible provider implementations to the roles that need them. To change the default provider in this repository, replace or modify `src/reference.ts`. The forum code does not import BBS types. Provider methods may be synchronous or asynchronous:

- `generateIssuer()` returns `{ secretKey, publicKey }`.
- `issueCredential(secretKey)` returns a private credential.
- `prove(publicKey, credential, context)` returns a fresh JSON-safe proof, hiding all credential messages and binding the exact context `Buffer` as the presentation header.
- `verify(publicKey, proof, context)` returns `true` only for a valid proof under that key and context. Throw or return `false` on failure.

Keys, credentials, and proofs are opaque to the wrapper, but the provider implementations used for issuing, proving, and verifying must agree on their formats. Keep the same suite, encodings, message mapping, and headers for interoperability with existing credentials, or plan credential reissuance when migrating. Run the integration tests with the replacement provider before deployment.

## Contributing

No contribution guidelines are currently documented.

## License

This project is licensed under the [Zero-Clause BSD License (0BSD)](LICENSE). Copyright (C) 2026 by TechGC.
