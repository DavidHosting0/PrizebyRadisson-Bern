import { IsOptional, IsString, MaxLength } from 'class-validator';

/** The EMMA sign-in of another hotel, as the admin page sends it. Empty passwords leave the stored ones as they are. */
export class UpdateHotelEmmaDto {
  /** The hotel in EMMA, like "CHBRNPR" for Bern. */
  @IsString()
  @MaxLength(16)
  hotelId!: string;

  /** Shared user of the hotel. */
  @IsString()
  @MaxLength(64)
  sapUser!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  sapPassword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  operatorCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  operatorPassword?: string;
}
