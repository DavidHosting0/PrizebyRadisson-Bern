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

/** Status chip in the ticket list (tinted background, readable text). */
export const BT_STATUS_CHIP: Record<BernTicketStatus, string> = {
  CREATED: 'bg-action/20 text-[#A9CBEE]',
  PRINTED: 'bg-success/20 text-[#9BDDB8]',
  IMPORTED: 'bg-[#8B7CF6]/20 text-[#CDC5FC]',
  INVALIDATED: 'bg-white/5 text-sidebar-muted',
};

/** Puma state chip; unknown states get the neutral look. */
export const BT_PLATFORM_CHIP: Record<string, string> = {
  CREATED: 'bg-white/5 text-slate-300',
  REDEEMED: 'bg-success/20 text-[#9BDDB8]',
  CANCELLED: 'bg-danger/20 text-[#F2B8B8]',
  EXPIRED: 'bg-white/5 text-sidebar-muted',
};

/** The activation code, red like in the extension; muted when the ticket is closed. */
export const BT_CODE_PILL =
  'inline-flex items-center rounded-md border border-[#C45C5C]/60 bg-[#C45C5C]/15 px-2.5 py-1 font-mono text-[13px] font-semibold tracking-[0.06em] text-[#F6A9AB] transition-colors hover:bg-[#C45C5C]/25';
export const BT_CODE_PILL_CLOSED =
  'inline-flex items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[13px] tracking-[0.06em] text-sidebar-muted line-through decoration-white/30';
