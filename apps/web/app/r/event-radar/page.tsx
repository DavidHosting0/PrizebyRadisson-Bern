'use client';

import { EventRadarPage } from '@/components/event-radar/EventRadarPage';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function ReceptionEventRadarPage() {
  const { enterMobile } = useReceptionMobileMode();
  return <EventRadarPage onEnterMobile={enterMobile} />;
}
