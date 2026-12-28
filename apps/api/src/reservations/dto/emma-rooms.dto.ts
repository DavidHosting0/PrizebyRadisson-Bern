import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNotEmpty, IsString, Matches, ValidateIf, ValidateNested } from 'class-validator';

export class EmmaRoomDto {
  @IsString()
  @IsNotEmpty()
  reservationId!: string;

  /** Room in EMMA right now; null when EMMA has none. */
  @ValidateIf((row: EmmaRoomDto) => row.roomNumber !== null)
  @Matches(/^\d{1,4}$/)
  roomNumber!: string | null;
}

export class EmmaRoomsDto {
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => EmmaRoomDto)
  rooms!: EmmaRoomDto[];
}
