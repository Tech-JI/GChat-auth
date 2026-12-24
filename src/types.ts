import * as crypto from "node:crypto";

export interface Persona {
  id: string;
  privateKey: crypto.KeyObject;
}

export interface Credential {
  message: string;
  signature: string;
}

export interface PostAttestation {
  id: string;
  challenge: string;
  proof: string;
  signature: string;
}

export interface IssuerProvider {
  generateIssuer(): Promise<Issuer> | Issuer;
  issueCredential(secretKey: string): Promise<Credential> | Credential;
}

export interface UserProvider {
  prove(publicKey: string, credential: Credential, context: Buffer): Promise<string> | string;
}

export interface ServerProvider {
  verify(publicKey: string, proof: string, context: Buffer): Promise<boolean> | boolean;
}

export interface AuthProvider extends IssuerProvider, UserProvider, ServerProvider {}

export interface Issuer {
  secretKey: string;
  publicKey: string;
}

export interface User {
  createPersona(): Persona;
  attestPost(persona: Persona, challenge: string, post: string): Promise<PostAttestation>;
}

export interface Server {
  challenge(): string;
  verifyPost(post: string, attestation: PostAttestation | null | unknown): Promise<string | null>;
}
