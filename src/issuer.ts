import referenceProvider from "./reference.js";
import type { IssuerProvider, Credential, Issuer } from "./types.js";

export interface IssuerApi {
  generateIssuer(): Promise<Issuer>;
  issueCredential(secretKey: string): Promise<Credential>;
}

export function createIssuer(provider: IssuerProvider = referenceProvider): IssuerApi {
  return {
    generateIssuer: async () => provider.generateIssuer(),
    issueCredential: async secretKey => provider.issueCredential(secretKey),
  };
}
