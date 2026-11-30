import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { canAccessFrontOffice } from './front-office-access';
import type {
  EmmaUpdateDossier,
  EmmaUpdateRunDetail,
  EmmaUpdateRunStatus,
  EmmaUpdateRunSummary,
  EmmaUpdateWarning,
} from '@housekeeping/shared';
import { compareRoomNumbers } from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import { PrismaService } from '../prisma/prisma.service';
import { decryptDetailBundle } from '../reservations/reservation-detail-bundle';
import { decryptFolioBundle } from '../reservations/reservation-folio-bundle';
import { decryptSensitivePayload } from '../reservations/reservation-sensitive';
import { ReservationsService } from '../reservations/reservations.service';
import { buildEmmaUpdateDossier } from './emma-update-dossier';
import { renderEmmaUpdatePdf } from './emma-update-pdf';

const STALE_RUN_MS = 45 * 60 * 1000;
const OUTAGE_LIMIT = 3;

type OpenCheckIn = {
  reservationId: string;
  roomId: string | null;
  sortOrder: number;
};

@Injectable()
export class EmmaUpdateService {
  private readonly log = new Logger(EmmaUpdateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    private readonly backupMode: EmmaBackupModeService,
    private readonly reservations: ReservationsService,
  ) {}

  async list(user: AuthenticatedUser, hotelId?: string): Promise<EmmaUpdateRunSummary[]> {
    await this.assertBackup(user);
    const hid = this.hotelId(hotelId);
    const runs = await this.prisma.emmaUpdateRun.findMany({
      where: { hotelId: hid },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    return runs.map((run) => this.toSummary(run));
  }

  async start(user: AuthenticatedUser, hotelId?: string): Promise<EmmaUpdateRunDetail> {
    await this.assertBackup(user);
    if (user.role !== UserRole.ADMIN && !user.effectivePermissions?.includes(PermissionCode.RESERVATIONS_SYNC)) {
      throw new ForbiddenException('Missing permission');
    }
    const hid = this.hotelId(hotelId);
    const active = await this.prisma.emmaUpdateRun.findFirst({
      where: { hotelId: hid, status: 'running' },
      orderBy: { createdAt: 'desc' },
    });
    if (active) {
      const age = Date.now() - active.createdAt.getTime();
      if (age < STALE_RUN_MS) return this.get(user, active.id);
      await this.prisma.emmaUpdateRun.update({
        where: { id: active.id },
        data: {
          status: 'error',
          finishedAt: new Date(),
          errorSummary: 'Lauf unterbrochen.',
        },
      });
    }

    const rows = await this.prisma.reservationSnapshot.findMany({
      where: { hotelId: hid, checkIn: true, checkOut: false },
      select: { reservationId: true, roomId: true },
    });
    const ordered: OpenCheckIn[] = [...rows]
      .sort((a, b) => compareRoomNumbers(a.roomId ?? '', b.roomId ?? ''))
      .map((row, sortOrder) => ({
        reservationId: row.reservationId,
        roomId: row.roomId,
        sortOrder,
      }));

    const run = await this.prisma.emmaUpdateRun.create({
      data: {
        hotelId: hid,
        createdById: user.id,
        status: 'running',
        total: ordered.length,
        done: 0,
        errorCount: 0,
      },
    });

    void this.process(run.id, hid, ordered).catch((error: unknown) => {
      const message = errorText(error);
      this.log.error(`[EmmaUpdate] run ${run.id} failed: ${message}`);
      return this.prisma.emmaUpdateRun.update({
        where: { id: run.id },
        data: { status: 'error', finishedAt: new Date(), errorSummary: message.slice(0, 500) },
      });
    });

    return this.get(user, run.id);
  }

  async get(user: AuthenticatedUser, runId: string): Promise<EmmaUpdateRunDetail> {
    await this.assertBackup(user);
    const run = await this.prisma.emmaUpdateRun.findUnique({
      where: { id: runId },
      include: {
        dossiers: {
          orderBy: { sortOrder: 'asc' },
          select: {
            reservationId: true,
            roomNumber: true,
            openBalance: true,
            warning: true,
            guestNameEnc: true,
          },
        },
      },
    });
    if (!run) throw new NotFoundException('EMMA update not found');
    return {
      ...this.toSummary(run),
      reservations: run.dossiers.map((row) => ({
        reservationId: row.reservationId,
        roomNumber: row.roomNumber,
        guestName: this.decryptName(row.guestNameEnc),
        openBalance: row.openBalance,
        warning: asWarning(row.warning),
      })),
    };
  }

  async dossier(user: AuthenticatedUser, runId: string, reservationId: string): Promise<EmmaUpdateDossier> {
    await this.assertBackup(user);
    const row = await this.prisma.emmaUpdateDossier.findUnique({
      where: { runId_reservationId: { runId, reservationId } },
      select: { payloadEnc: true },
    });
    if (!row) throw new NotFoundException('EMMA update reservation not found');
    const plain = this.cipher.decryptSafe(row.payloadEnc);
    if (!plain) throw new NotFoundException('EMMA update reservation not found');
    return JSON.parse(plain) as EmmaUpdateDossier;
  }

  async pdf(user: AuthenticatedUser, runId: string): Promise<{ filename: string; body: Buffer }> {
    await this.assertBackup(user);
    const run = await this.prisma.emmaUpdateRun.findUnique({
      where: { id: runId },
      include: { dossiers: { orderBy: { sortOrder: 'asc' }, select: { payloadEnc: true } } },
    });
    if (!run) throw new NotFoundException('EMMA update not found');
    const dossiers = run.dossiers.flatMap((row) => {
      const plain = this.cipher.decryptSafe(row.payloadEnc);
      if (!plain) return [];
      return [JSON.parse(plain) as EmmaUpdateDossier];
    });
    const body = await renderEmmaUpdatePdf({ createdAt: run.createdAt, dossiers });
    const stamp = run.createdAt.toISOString().slice(0, 16).replace(/[:T]/g, '');
    return { filename: `emma-update-${stamp}.pdf`, body };
  }

  private async process(runId: string, hotelId: string, rows: OpenCheckIn[]): Promise<void> {
    let errorCount = 0;
    let outageStreak = 0;
    let emmaDown = false;
    let errorSummary: string | null = null;

    for (const row of rows) {
      const refresh = emmaDown
        ? { warning: 'both' as const, detailError: null, folioError: null }
        : await this.refreshReservation(row.reservationId, hotelId);
      if (refresh.warning) errorCount += 1;
      if (!emmaDown && refresh.warning === 'both' && isEmmaOutage(refresh.detailError, refresh.folioError)) {
        outageStreak += 1;
        if (outageStreak >= OUTAGE_LIMIT) {
          emmaDown = true;
          errorSummary = 'EMMA nicht erreichbar. Restliche Check-ins aus dem lokalen Stand.';
          this.log.warn(`[EmmaUpdate] run ${runId} switched to local cache after ${OUTAGE_LIMIT} outages`);
        }
      } else if (!refresh.warning || refresh.warning === 'detail' || refresh.warning === 'folio') {
        outageStreak = 0;
      }

      const dossier = await this.dossierFromSnapshot(
        hotelId,
        row.reservationId,
        refresh.warning,
      );
      await this.prisma.emmaUpdateDossier.create({
        data: {
          runId,
          reservationId: row.reservationId,
          roomNumber: dossier.roomNumber,
          openBalance: dossier.openBalance,
          warning: dossier.warning,
          guestNameEnc: dossier.guestName ? this.cipher.encrypt(dossier.guestName) : null,
          payloadEnc: this.cipher.encrypt(JSON.stringify(dossier)),
          sortOrder: row.sortOrder,
        },
      });
      await this.prisma.emmaUpdateRun.update({
        where: { id: runId },
        data: { done: { increment: 1 }, errorCount, errorSummary },
      });
    }

    const status: EmmaUpdateRunStatus = errorCount > 0 ? 'partial' : 'ok';
    await this.prisma.emmaUpdateRun.update({
      where: { id: runId },
      data: { status, finishedAt: new Date(), errorCount, errorSummary },
    });
  }

  private async refreshReservation(
    reservationId: string,
    hotelId: string,
  ): Promise<{ warning: EmmaUpdateWarning | null; detailError: string | null; folioError: string | null }> {
    let detailError: string | null = null;
    let folioError: string | null = null;
    try {
      await this.reservations.fetchDetailFromEmma(reservationId, hotelId);
    } catch (error) {
      detailError = errorText(error);
      this.log.warn(`[EmmaUpdate] detail ${reservationId}: ${detailError}`);
    }
    if (!(detailError && isEmmaOutage(detailError, null))) {
      try {
        await this.reservations.fetchFolioFromEmma(reservationId, hotelId);
      } catch (error) {
        folioError = errorText(error);
        this.log.warn(`[EmmaUpdate] folio ${reservationId}: ${folioError}`);
      }
    } else {
      folioError = detailError;
    }
    return { warning: warningFor(detailError, folioError), detailError, folioError };
  }

  private async dossierFromSnapshot(
    hotelId: string,
    reservationId: string,
    warning: EmmaUpdateWarning | null,
  ): Promise<EmmaUpdateDossier> {
    const row = await this.prisma.reservationSnapshot.findUnique({
      where: { hotelId_reservationId: { hotelId, reservationId } },
    });
    if (!row) {
      const now = new Date().toISOString();
      return buildEmmaUpdateDossier({
        reservationId,
        roomId: null,
        arrivalDate: null,
        departureDate: null,
        nightsStay: null,
        roomType: null,
        mealPlan: null,
        numPax: null,
        sensitive: null,
        detail: null,
        folio: null,
        warning: 'missing',
        refreshedAt: now,
      });
    }
    return buildEmmaUpdateDossier({
      reservationId: row.reservationId,
      roomId: row.roomId,
      arrivalDate: row.arrivalDate,
      departureDate: row.departureDate,
      nightsStay: row.nightsStay,
      roomType: row.roomType,
      mealPlan: row.mealPlan,
      numPax: row.numPax,
      sensitive: decryptSensitivePayload(this.cipher, row.sensitiveEnc),
      detail: decryptDetailBundle(this.cipher, row.detailEnc),
      folio: decryptFolioBundle(this.cipher, row.folioEnc),
      warning,
      refreshedAt: new Date().toISOString(),
    });
  }

  private async assertBackup(user: AuthenticatedUser): Promise<void> {
    const backup = await this.backupMode.getState();
    if (!canAccessFrontOffice(user, backup.active)) {
      throw new ForbiddenException('EMMA backup mode is not active');
    }
  }

  private hotelId(hotelId?: string): string {
    return hotelId?.trim() || process.env.EMMA_HOTEL_ID?.trim() || 'CHBRNPR';
  }

  private decryptName(payload: string | null): string | null {
    if (!payload) return null;
    return this.cipher.decryptSafe(payload);
  }

  private toSummary(run: {
    id: string;
    status: string;
    createdAt: Date;
    finishedAt: Date | null;
    total: number;
    done: number;
    errorCount: number;
    errorSummary: string | null;
  }): EmmaUpdateRunSummary {
    return {
      id: run.id,
      status: run.status as EmmaUpdateRunStatus,
      createdAt: run.createdAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      total: run.total,
      done: run.done,
      errorCount: run.errorCount,
      errorSummary: run.errorSummary,
    };
  }
}

function warningFor(detailError: string | null, folioError: string | null): EmmaUpdateWarning | null {
  if (detailError && folioError) return 'both';
  if (detailError) return 'detail';
  if (folioError) return 'folio';
  return null;
}

function isEmmaOutage(detailError: string | null, folioError: string | null): boolean {
  const text = `${detailError ?? ''} ${folioError ?? ''}`;
  return /ECONN|ETIMEDOUT|ENOTFOUND|socket|timeout|EMMA-Integration ist deaktiviert|EMMA_AUTO_SYNC|502|503|504|session|CSRF|login|fetch failed/i.test(
    text,
  );
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function asWarning(value: string | null): EmmaUpdateWarning | null {
  if (value === 'detail' || value === 'folio' || value === 'both' || value === 'missing') return value;
  return null;
}
