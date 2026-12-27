/** Printing at the front office: the server makes the document, a print computer puts it on paper. */

export type PrintJobKind = 'REGISTRATION_CARD' | 'TEST_PAGE';

/**
 * PREPARING: the server is making the PDF. QUEUED: waiting for the print computer.
 * SENT: handed over, not confirmed yet. PRINTING: the print computer has it.
 */
export type PrintJobStatus = 'PREPARING' | 'QUEUED' | 'SENT' | 'PRINTING' | 'PRINTED' | 'FAILED';

/** A printer people can choose. */
export type PrintPrinterOption = {
  id: string;
  name: string;
  /** False when the print computer is offline or no longer sees the printer. */
  available: boolean;
  /** What is wrong, e.g. "Papier leer"; null = ready. */
  problem: string | null;
};

export type PrintJobDto = {
  id: string;
  kind: PrintJobKind;
  status: PrintJobStatus;
  printerName: string;
  /** Error, or what the printer is waiting for. */
  message: string | null;
  createdAt: string;
  finishedAt: string | null;
};

/** For the admin list: also who printed what. */
export type PrintJobLogDto = PrintJobDto & {
  reservationId: string | null;
  createdByName: string | null;
};

export type PrintPrinterAdminDto = PrintPrinterOption & {
  /** Name of the printer queue on the print computer. */
  queue: string;
  model: string | null;
  /** Switched on by an admin; only these can be chosen. */
  enabled: boolean;
};

export type PrintStationDto = {
  id: string;
  name: string;
  paired: boolean;
  /** A pairing code was made and is still valid and unused. */
  codeOpen: boolean;
  online: boolean;
  lastSeenAt: string | null;
  agentVersion: string | null;
  printers: PrintPrinterAdminDto[];
};

/** The code is shown once and works once. */
export type PrintPairingCodeDto = { stationId: string; code: string; expiresAt: string };
