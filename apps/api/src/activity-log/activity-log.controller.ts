import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ActivityLogArea,
  ActivityLogImportance,
  ActivityLogKind,
  PermissionCode,
} from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { ACTIVITY_AREA_LABELS, ACTIVITY_IMPORTANCE_LABELS } from './activity-events';
import { ActivityLogService } from './activity-log.service';
import { ACTIVITY_RETENTION } from './activity-log-retention.service';

function oneOf<T extends string>(values: Record<string, T>, raw?: string): T | undefined {
  return raw && (Object.values(values) as string[]).includes(raw) ? (raw as T) : undefined;
}

function dateOrUndefined(raw?: string): Date | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

@Controller('activity-log')
export class ActivityLogController {
  constructor(private readonly activityLog: ActivityLogService) {}

  @Get()
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  list(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('actorUserId') actorUserId?: string,
    @Query('area') area?: string,
    @Query('excludeArea') excludeArea?: string,
    @Query('importance') importance?: string,
    @Query('kind') kind?: string,
    @Query('includeTechnical') includeTechnical?: string,
    @Query('action') action?: string,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: string,
    @Query('success') success?: string,
    @Query('search') search?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.activityLog.list({
      from: dateOrUndefined(from),
      to: dateOrUndefined(to),
      actorUserId: actorUserId || undefined,
      area: oneOf(ActivityLogArea, area),
      excludeArea: oneOf(ActivityLogArea, excludeArea),
      importance: oneOf(ActivityLogImportance, importance),
      kind: oneOf(ActivityLogKind, kind),
      includeTechnical: includeTechnical === 'true',
      action: action || undefined,
      resourceType: resourceType || undefined,
      resourceId: resourceId || undefined,
      success: success === 'true' ? true : success === 'false' ? false : undefined,
      search: search || undefined,
      cursor: cursor || undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('summary')
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  summary(@Query('from') from?: string, @Query('to') to?: string) {
    const end = dateOrUndefined(to) ?? new Date();
    const start = dateOrUndefined(from) ?? new Date(end.getTime() - 7 * 86400_000);
    return this.activityLog.summary(start, end);
  }

  /** Filter options and retention rules for the admin page. */
  @Get('options')
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  options() {
    return {
      areas: Object.entries(ACTIVITY_AREA_LABELS).map(([code, label]) => ({ code, label })),
      importance: Object.entries(ACTIVITY_IMPORTANCE_LABELS).map(([code, label]) => ({
        code,
        label,
        keep: ACTIVITY_RETENTION[code as ActivityLogImportance],
      })),
    };
  }

  @Get(':id')
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  detail(@Param('id') id: string) {
    return this.activityLog.getById(id);
  }
}
