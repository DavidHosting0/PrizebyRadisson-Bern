import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ToggleReactionDto {
  /** Unicode emoji or short emoji sequence (e.g. "👍", "❤️"). */
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  emoji!: string;

  /** Only add, never take away: a second tap on the button of a push must not undo the first. */
  @IsOptional()
  @IsBoolean()
  keep?: boolean;
}
