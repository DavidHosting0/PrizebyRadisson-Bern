'use client';

import { OccupancyForecastPage } from '@/components/occupancy-forecast/OccupancyForecastPage';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function ReceptionForecastPage() {
  const { enterMobile } = useReceptionMobileMode();
  return <OccupancyForecastPage onEnterMobile={enterMobile} />;
}
