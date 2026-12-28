import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNotEmpty, IsString, Matches, ValidateNested } from 'class-validator';

export class AcceptedRoomDto {
  @IsString()
  @IsNotEmpty()
  reservationId!: string;

  @Matches(/^\d{1,4}$/)
  roomNumber!: string;
}

export class AcceptRoomSuggestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AcceptedRoomDto)
  items!: AcceptedRoomDto[];
}
