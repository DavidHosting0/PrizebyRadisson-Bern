import { SHIFT_HANDOVER_NOTE_MAX_LENGTH } from '@housekeeping/shared';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateShiftHandoverNoteDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(SHIFT_HANDOVER_NOTE_MAX_LENGTH)
  body!: string;
}
