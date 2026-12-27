'use client';

import { OccupancyForecastPage } from '@/components/occupancy-forecast/OccupancyForecastPage';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';

export default function SupervisorForecastPage() {
  const { enterMobile } = useSupervisorMobileMode();
  return <OccupancyForecastPage onEnterMobile={enterMobile} />;
}
