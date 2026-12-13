import type { Request } from 'express';
import { describeDevice } from './device';

/** Where a request comes from: IP, raw User-Agent and a short device name. */
export type RequestClient = {
  ipAddress?: string;
  userAgent?: string;
  device?: string | null;
};

export function clientIp(req: Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) {
    return forwarded.split(',')[0]?.trim();
  }
  return req.ip || req.socket?.remoteAddress;
}

export function requestClient(req: Request): RequestClient {
  const userAgent = req.headers['user-agent'];
  const origin = req.headers.origin;
  return {
    ipAddress: clientIp(req),
    userAgent,
    device: describeDevice(userAgent, typeof origin === 'string' ? origin : undefined),
  };
}
