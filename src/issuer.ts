import referenceProvider from "./reference.js";
import type { AuthProvider, Credential, Issuer } from "./types.js";

export interface IssuerApi {
  generateIssuer(): Promise<Issuer>;
  issueCredential(secretKey: string): Promise<Credential>;
}

export function createIssuer(provider: AuthProvider = referenceProvider): IssuerApi {
  return {
    generateIssuer: async () => provider.generateIssuer(),
    issueCredential: async secretKey => provider.issueCredential(secretKey),
  };
}
