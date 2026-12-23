import * as crypto from "node:crypto";

export interface Persona {
  id: string;
  privateKey: crypto.KeyObject;
}

export interface Credential {
  message: string;
  signature: string;
}

export interface Authorization {
  id: string;
  challenge: string;
  proof: string;
  signature: string;
}

export interface AuthProvider {
  generateIssuer(): Promise<Issuer> | Issuer;
  issueCredential(secretKey: string): Promise<Credential> | Credential;
  prove(publicKey: string, credential: Credential, context: Buffer): Promise<string> | string;
  verify(publicKey: string, proof: string, context: Buffer): Promise<boolean> | boolean;
}

export interface Issuer {
  secretKey: string;
  publicKey: string;
}

export interface Holder {
  createPersona(): Persona;
  authorizePost(persona: Persona, challenge: string, post: string): Promise<Authorization>;
}

export interface Verifier {
  challenge(): string;
  verifyPost(post: string, authorization: Authorization | null | unknown): Promise<string | null>;
}
