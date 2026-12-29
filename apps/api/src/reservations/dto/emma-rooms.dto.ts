import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class EmmaRoomDto {
  @IsString()
  @IsNotEmpty()
  reservationId!: string;

  /** Room in EMMA right now; null when EMMA has none. */
  @ValidateIf((row: EmmaRoomDto) => row.roomNumber !== null)
  @Matches(/^\d{1,4}$/)
  roomNumber!: string | null;
}

/** EMMA did not let this guest have this room. */
export class RefusedRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  reservationId!: string;

  @Matches(/^\d{1,4}$/)
  roomNumber!: string;

  /** What EMMA answered, for the log. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  message?: string;
}

export class EmmaRoomsDto {
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => EmmaRoomDto)
  rooms!: EmmaRoomDto[];

  /** From extension 1.1.62 on. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => RefusedRoomDto)
  refused?: RefusedRoomDto[];
}
