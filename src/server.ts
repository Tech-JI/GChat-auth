import referenceProvider from "./reference.js";
import * as crypto from "node:crypto";
import type { ServerProvider, Authorization, Server } from "./types.js";
import { checkForum, context } from "./context.js";

const PENDING_CAPACITY = 10000;
const PENDING_EXPIRY_MS = 120000;

export interface ServerApi {
  createServer(publicKey: string, forum: string): Server;
}

export function createServer(provider: ServerProvider = referenceProvider): ServerApi {
  function createServer(publicKey: string, forum: string): Server {
    checkForum(forum);
    const pending = new Map<string, number>();
    return {
      challenge() {
        const now = Date.now();
        for (const [token, expiry] of pending) {
          if (expiry > now) break;
          pending.delete(token);
        }
        if (pending.size >= PENDING_CAPACITY) throw new Error("Too many pending challenges");
        const token = crypto.randomBytes(32).toString("base64url");
        pending.set(token, now + PENDING_EXPIRY_MS);
        return token;
      },
      async verifyPost(post, authorization) {
        try {
          if (!authorization || typeof authorization !== "object") return null;
          const { id, challenge, proof, signature } = authorization as Partial<Authorization>;
          const expiry = pending.get(challenge as string);
          if (!expiry || expiry <= Date.now()) return null;
          if (typeof id !== "string" || typeof signature !== "string") return null;
          const key = crypto.createPublicKey({
            format: "jwk",
            key: { kty: "OKP", crv: "Ed25519", x: id },
          });
          if (key.export({ format: "jwk" }).x !== id) return null;
          const data = context(forum, id, challenge as string, post);
          const signatureBytes = Buffer.from(signature, "base64url");
          if (signatureBytes.toString("base64url") !== signature ||
              !crypto.verify(null, data, key, signatureBytes)) return null;
          if (await provider.verify(publicKey, proof as string, data) !== true) return null;
          return expiry > Date.now() && pending.delete(challenge as string) ? id : null;
        } catch {
          return null;
        }
      },
    };
  }
  return { createServer };
}
