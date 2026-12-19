import { BadRequestException } from '@nestjs/common';

/**
 * The server sends stored passwords to the address configured for an integration.
 * So that nobody can have them sent elsewhere by changing that address, only the
 * provider's own domain is accepted, and only over HTTPS.
 */
export function assertTrustedServer(address: string, domain: string): void {
  let url: URL | null = null;
  try {
    url = new URL(address);
  } catch {
    // Not a full address: refused below.
  }
  const host = url?.hostname.toLowerCase();
  if (url?.protocol === 'https:' && (host === domain || host?.endsWith(`.${domain}`))) return;
  throw new BadRequestException(
    `Diese Adresse ist nicht erlaubt. Sie muss mit https:// beginnen und zu ${domain} gehören.`,
  );
}
