import type { BernTicketStatus } from '@housekeeping/shared';

// Kept under components/ so Tailwind's content scan picks up these classes.

export const BT_STATUS_DOT: Record<BernTicketStatus, string> = {
  CREATED: 'bg-action',
  PRINTED: 'bg-success',
  IMPORTED: 'bg-[#8B7CF6]',
  INVALIDATED: 'bg-sidebar-muted/60',
};

/** Puma state from the status sync; unknown states get the neutral dot. */
export const BT_PLATFORM_DOT: Record<string, string> = {
  CREATED: 'bg-action',
  REDEEMED: 'bg-success',
  CANCELLED: 'bg-danger',
  EXPIRED: 'bg-sidebar-muted',
};
