'use client';

import { EventRadarPage } from '@/components/event-radar/EventRadarPage';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';

export default function SupervisorEventRadarPage() {
  const { enterMobile } = useSupervisorMobileMode();
  return <EventRadarPage onEnterMobile={enterMobile} />;
}
