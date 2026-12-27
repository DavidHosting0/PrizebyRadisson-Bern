import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import {
  REVIEW_DESIGN_TITLES,
  REVIEW_QR_MATERIALS,
  REVIEW_QR_PLACEMENTS,
  REVIEW_QR_SLUG_PATTERN,
  type ReviewDesign,
  type ReviewQrMaterial,
  type ReviewQrPlacement,
} from '@housekeeping/shared';

export class CreateReviewQrCodeDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsIn(REVIEW_QR_PLACEMENTS) placement!: ReviewQrPlacement;
  @IsIn(REVIEW_QR_MATERIALS) material!: ReviewQrMaterial;
  @IsOptional() @IsIn(['CLASSIC', ...Object.keys(REVIEW_DESIGN_TITLES)]) design?: ReviewDesign;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) quantity?: number | null;
  /** Word after /q/; generated when left out. */
  @IsOptional() @Matches(REVIEW_QR_SLUG_PATTERN) slug?: string;
}

/** The slug is missing on purpose: it is on paper. */
export class UpdateReviewQrCodeDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) quantity?: number | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class UpdateReviewQrSettingsDto {
  @IsOptional() @IsString() @MaxLength(200) publicBaseUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) bookingReviewUrl?: string;
  @IsOptional() @ValidateIf((o: UpdateReviewQrSettingsDto) => o.contactEmail !== '') @IsEmail() contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(60) voucherOfferDe?: string;
  @IsOptional() @IsString() @MaxLength(60) voucherOfferEn?: string;
}
