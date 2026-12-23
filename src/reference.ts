import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import type { AuthProvider, Credential, Issuer } from "./types.js";

const require = createRequire(import.meta.url);
const { BBS } = require("../build/bbs/bbs.js");

const bbs = new BBS();
const generators = bbs.create_generators(1);
const header = Buffer.from("gchat/membership/v1");
const encode = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");

function decode(text: string, size: number): Buffer {
  if (typeof text !== "string" || text.length !== Math.ceil(size * 4 / 3)) {
    throw new Error("Invalid BBS field length");
  }
  const bytes = Buffer.from(text, "base64url");
  if (bytes.length !== size || encode(bytes) !== text) throw new Error("Invalid BBS encoding");
  return bytes;
}

function publicPoint(publicKey: string) {
  return bbs.octets_to_pubkey(decode(publicKey, 96));
}

const provider: AuthProvider = {
  generateIssuer(): Issuer {
    const seed = randomBytes(32);
    const pk = bbs.SkToPk(bbs.KeyGen(seed));
    return { secretKey: encode(seed), publicKey: encode(pk.toOctets()) };
  },

  async issueCredential(secretKey: string): Promise<Credential> {
    const sk = bbs.KeyGen(decode(secretKey, 32));
    const message = randomBytes(32);
    const signature = bbs.Sign(
      sk,
      bbs.SkToPk(sk),
      header,
      [bbs.MapMessageToScalarAsHash(message)],
      await generators,
    );
    return { message: encode(message), signature: encode(signature) };
  },

  async prove(publicKey: string, credential: Credential, context: Buffer): Promise<string> {
    const pk = publicPoint(publicKey);
    const messages = [bbs.MapMessageToScalarAsHash(decode(credential.message, 32))];
    const signature = decode(credential.signature, 80);
    const gens = await generators;
    bbs.Verify(pk, signature, header, messages, gens);
    return encode(bbs.ProofGen(pk, signature, header, context, messages, gens, []));
  },

  async verify(publicKey: string, proof: string, context: Buffer): Promise<boolean> {
    // Three compressed points and five scalars for exactly one hidden message.
    bbs.ProofVerify(publicPoint(publicKey), decode(proof, 304), header, context, [], await generators, []);
    return true;
  },
};

export default provider;
