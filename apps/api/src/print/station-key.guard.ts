import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { PrintStation } from '@prisma/client';
import type { Request } from 'express';
import { PrintStationsService } from './print-stations.service';

export type StationRequest = Request & { station: PrintStation };

/** Lets in a paired print computer: "Authorization: Station <key>". */
@Injectable()
export class StationKeyGuard implements CanActivate {
  constructor(private readonly stations: PrintStationsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<StationRequest>();
    const key = /^Station (\S{20,100})$/.exec(req.headers.authorization ?? '')?.[1];
    const station = key ? await this.stations.authenticate(key) : null;
    if (!station) throw new UnauthorizedException('Dieser Druck-PC ist nicht gekoppelt.');
    req.station = station;
    return true;
  }
}
