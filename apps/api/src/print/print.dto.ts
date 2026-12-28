import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CreateStationDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(60)
  name!: string;
}

export class UpdatePrinterDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class ChooseAutomaticPrinterDto {
  /** Null: this document is not printed. */
  @ValidateIf((dto: ChooseAutomaticPrinterDto) => dto.printerId !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  printerId!: string | null;
}

export class PrintRegistrationCardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  printerId!: string;

  @IsString()
  @MaxLength(20)
  reservationId!: string;
}

export class PairStationDto {
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  version?: string;
}

export class ReportedPrinterDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(127)
  queue!: string;

  @IsOptional()
  @IsString()
  @MaxLength(127)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(127)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  problem?: string;
}

export class ReportPrintersDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  version?: string;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ReportedPrinterDto)
  printers!: ReportedPrinterDto[];
}

export class ReportJobDto {
  @IsIn(['PRINTING', 'PRINTED', 'FAILED'])
  status!: 'PRINTING' | 'PRINTED' | 'FAILED';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  message?: string;
}
