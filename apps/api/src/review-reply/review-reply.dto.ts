import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MAX_REVIEW_CHARS, MAX_SETTINGS_TEXT_CHARS } from './review-reply-logic';

export class DraftReviewReplyDto {
  /** The review as shown on Booking: title, liked and disliked part. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_REVIEW_CHARS)
  review!: string;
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
