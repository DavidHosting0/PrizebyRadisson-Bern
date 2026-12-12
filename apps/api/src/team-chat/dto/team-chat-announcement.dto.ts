import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateTeamChatAnnouncementDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  /** Popup and chat bar are shown until this time (ISO 8601). */
  @IsISO8601()
  expiresAt!: string;

  /** Answer options of an optional poll (2–6 non-empty entries). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  pollOptions?: string[];

  @IsOptional()
  @IsBoolean()
  pollMultiple?: boolean;
}

export class VoteTeamChatAnnouncementDto {
  /** Chosen option ids; replaces the user's earlier answer. Empty removes it. */
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  optionIds!: string[];
}
