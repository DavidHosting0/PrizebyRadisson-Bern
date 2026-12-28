import type { Logger } from '@nestjs/common';

/**
 * Sends a notification about something that is saved already. A problem with the
 * notification is logged and must not look as if the saving had failed.
 */
export async function sendSafely(log: Logger, what: string, send: () => Promise<unknown>) {
  try {
    await send();
  } catch (e) {
    log.error(`Notification failed for ${what}: ${e instanceof Error ? e.message : String(e)}`);
  }
}
