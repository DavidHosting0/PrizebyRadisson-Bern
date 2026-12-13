export { BERN_TICKET_2FA_REQUIRED } from '@housekeeping/shared';

/**
 * Failure of a BernTicket / Puma action. `code` is BERN_TICKET_2FA_REQUIRED
 * when Puma waits for a 2FA code, PROXY_ERROR when Puma refused or could not
 * be reached, NOT_CONFIGURED without Puma access.
 */
export class BtApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'BtApiError';
    this.status = status;
    this.code = code;
  }
}
