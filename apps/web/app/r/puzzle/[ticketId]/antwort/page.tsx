'use client';

import { useParams } from 'next/navigation';
import { ReplyReview } from '@/components/puzzle/ReplyReview';

/** Step 3: everything prepared, a person checks it, and the button top right (or Enter) sends it. */
export default function PuzzelReplyPage() {
  const ticketId = String(useParams().ticketId ?? '');
  // On to the next ticket: start afresh, so no text or file of the first ends up in the second.
  return <ReplyReview key={ticketId} ticketId={ticketId} />;
}
