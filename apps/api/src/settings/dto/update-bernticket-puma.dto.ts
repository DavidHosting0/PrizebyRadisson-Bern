import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/** Admin → BernTicket: Puma access. Blank secrets keep the stored value. */
export class UpdateBernTicketPumaDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  baseUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  username?: string;

  /** If omitted or blank, the stored password is kept */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  password?: string;

  /** If omitted or blank, the stored API token is kept */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  apiToken?: string;

  @IsOptional()
  @IsBoolean()
  clearApiToken?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  hostId?: string;
}
