'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { NAV_COUNTS_QUERY_KEY } from '@/lib/hooks/useNavCounts';
import { getSocket } from '@/lib/socket';

/** A cancelled request arrives as "updated". */
const EVENTS = [
  'service_request.created',
  'service_request.claimed',
  'service_request.resolved',
  'service_request.updated',
];

/** Keeps the lists of service requests up to date while they are open. */
export function useServiceRequestsRealtime() {
  const qc = useQueryClient();

  useEffect(() => {
    const socket = getSocket(localStorage.getItem('accessToken'));
    if (!socket) return;
    const onChange = () => {
      void qc.invalidateQueries({ queryKey: ['service-requests'] });
      void qc.invalidateQueries({ queryKey: NAV_COUNTS_QUERY_KEY });
    };
    for (const event of EVENTS) socket.on(event, onChange);
    return () => {
      for (const event of EVENTS) socket.off(event, onChange);
    };
  }, [qc]);
}
