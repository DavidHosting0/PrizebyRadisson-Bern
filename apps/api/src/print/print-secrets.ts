import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Without 0/O, 1/I/L: the code may be typed by hand. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const newStationKey = () => randomBytes(32).toString('base64url');

/** "K7QM-2XPD"; more groups for a code nobody has to type. */
export function newPairingCode(groups = 2): string {
  const group = () => Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  return Array.from({ length: groups }, group).join('-');
}

/** Same hash however the code was typed. */
export const pairingCodeHash = (code: string) => sha256(`pair:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`);
