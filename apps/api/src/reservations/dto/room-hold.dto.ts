import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export class RoomHoldInputDto {
  @Matches(ISO_DAY)
  fromDate!: string;

  @Matches(ISO_DAY)
  toDate!: string;

  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  @Min(-1, { each: true })
  @Max(7, { each: true })
  floors!: number[];

  @IsArray()
  @ArrayMaxSize(250)
  @Matches(/^\d{1,3}$/, { each: true })
  roomNumbers!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string | null;

  @IsOptional()
  @IsBoolean()
  allowDepartureOnFirstDay?: boolean;
}
