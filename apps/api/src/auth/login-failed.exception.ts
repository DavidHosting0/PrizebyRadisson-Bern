import { UnauthorizedException } from '@nestjs/common';

export type LoginFailureReason = 'UNKNOWN_EMAIL' | 'WRONG_PASSWORD' | 'INACTIVE';

const NOTES: Record<LoginFailureReason, string> = {
  UNKNOWN_EMAIL: 'unbekannte E-Mail',
  WRONG_PASSWORD: 'falsches Passwort',
  INACTIVE: 'Konto deaktiviert',
};

/**
 * Failed login. The answer to the browser is the same for every reason (no hint
 * for someone guessing accounts); the reason only goes to the activity log.
 */
export class LoginFailedException extends UnauthorizedException {
  /** Read by the activity log interceptor. */
  readonly activityNote: string;

  constructor(readonly reason: LoginFailureReason) {
    super('Invalid credentials');
    this.activityNote = NOTES[reason];
  }
}
