import { IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MAX_REVIEW_CHARS, MAX_SETTINGS_TEXT_CHARS } from './review-reply-logic';

export class DraftReviewReplyDto {
  /** The review as shown on Booking: title, liked and disliked part. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_REVIEW_CHARS)
  review!: string;

  /** The guest's score on Booking (1–10); extension 1.1.41+ sends it when it finds one on the card. */
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 1 })
  @Min(1)
  @Max(10)
  score?: number;
}

export class UpdateReviewReplySettingsDto {
  /** Style rules; empty or equal to the default ⇒ the default is used. */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SETTINGS_TEXT_CHARS)
  style?: string;

  /** Hotel facts; empty or equal to the default ⇒ the default is used. */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SETTINGS_TEXT_CHARS)
  facts?: string;
}
