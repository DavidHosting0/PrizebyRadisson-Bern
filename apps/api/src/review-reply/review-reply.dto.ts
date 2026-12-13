import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_CATEGORY_NAME_CHARS,
  MAX_REVIEW_CATEGORIES,
  MAX_REVIEW_CHARS,
  MAX_SETTINGS_TEXT_CHARS,
} from './review-reply-logic';

class ReviewCategoryScoreDto {
  /** As Booking shows it: «Staff», «Location», «Value for money» … */
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CATEGORY_NAME_CHARS)
  name!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 1 })
  @Min(1)
  @Max(10)
  score!: number;
}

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

  /** The category scores on the card (extension 1.1.43+); never the overall score. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REVIEW_CATEGORIES)
  @ValidateNested({ each: true })
  @Type(() => ReviewCategoryScoreDto)
  categories?: ReviewCategoryScoreDto[];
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
