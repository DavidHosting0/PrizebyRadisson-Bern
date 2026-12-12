import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Same rules as the former gateway: guest, dates, booking or OTA number. */
export class CreateBernTicketDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Name des Gastes ist erforderlich' })
  @MaxLength(200)
  guestName!: string;

  @IsISO8601({}, { message: 'Gültig ab (Datum) erforderlich' })
  validFrom!: string;

  @IsISO8601({}, { message: 'Gültig bis (Datum) erforderlich' })
  validTo!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ticketsAmount?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  bookingNumber?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  otaNumber?: string;
}

export class UpdateBernTicketDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Gastname ist erforderlich' })
  @MaxLength(200)
  guestName!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  bookingNumber?: string;

  @IsISO8601({}, { message: 'Gültig ab ist erforderlich' })
  validFrom!: string;

  @IsISO8601({}, { message: 'Gültig bis ist erforderlich' })
  validTo!: string;

  @Type(() => Number)
  @IsInt({ message: 'Mindestens 1 Ticket' })
  @Min(1, { message: 'Mindestens 1 Ticket' })
  ticketsAmount!: number;

  @IsOptional()
  @IsIn(['SINGLE', 'GROUP'])
  ticketType?: 'SINGLE' | 'GROUP';

  /** Sent by older panel versions with the create body; ignored. */
  @IsOptional()
  @IsString()
  otaNumber?: string;
}

export class BernTicketPdfGuestDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  guestFirstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  guestName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  guestBirthDate?: string;
}

export class BernTicketPdfDto extends BernTicketPdfGuestDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  ticketIdOverride?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  desiredTicketCount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BernTicketPdfGuestDto)
  guestEntries?: BernTicketPdfGuestDto[];
}

export class Complete2faDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: '2FA-Code ist erforderlich' })
  @MaxLength(20)
  code!: string;
}

/** Multipart field next to the Excel file. */
export class BernTicketImportDto {
  @IsOptional()
  @IsIn(['SINGLE', 'GROUP', ''], { message: 'Ungültiger Ticket-Typ. Erlaubt: SINGLE, GROUP oder leer.' })
  ticketType?: 'SINGLE' | 'GROUP' | '';
}

export const BERN_TICKET_STATUSES = ['CREATED', 'PRINTED', 'IMPORTED', 'INVALIDATED'] as const;

export class ListBernTicketsQuery {
  @IsOptional()
  @IsIn(BERN_TICKET_STATUSES as unknown as string[])
  status?: (typeof BERN_TICKET_STATUSES)[number];

  @IsOptional()
  @IsString()
  createdById?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}
