import referenceProvider from "./reference.js";
import * as crypto from "node:crypto";
import { checkForum, context } from "./context.js";
import type { AuthProvider, Credential, User, Persona } from "./types.js";

export function createUser(provider: AuthProvider = referenceProvider): {
  createUser(publicKey: string, credential: Credential, forum: string): User;
} {
  function createUser(publicKey: string, credential: Credential, forum: string): User {
    checkForum(forum);
    return {
      createPersona,
      async authorizePost(persona, challenge, post) {
        const data = context(forum, persona.id, challenge, post);
        const proof = await provider.prove(publicKey, credential, data);
        const signature = crypto.sign(null, data, persona.privateKey).toString("base64url");
        return { id: persona.id, challenge, proof, signature };
      },
    };
  }

  return { createUser };
}

function createPersona(): Persona {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  return { id: publicKey.export({ format: "jwk" }).x as string, privateKey };
}
