import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { RoomDamageType } from '@prisma/client';

export class CreateDamageReportDto {
  @IsString()
  @IsNotEmpty()
  roomId!: string;

  @IsEnum(RoomDamageType)
  damageType!: RoomDamageType;

  @IsString()
  @IsNotEmpty()
  description!: string;

  /** Optional: reports can be created without a photo. */
  @IsOptional()
  @IsString()
  photoS3Key?: string;
}
