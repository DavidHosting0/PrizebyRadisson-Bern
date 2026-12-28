import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DIRECT_CHAT_MAX_ATTACHMENTS, DIRECT_CHAT_MAX_TEXT } from '@housekeeping/shared';

export class PresignDirectFileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  contentType?: string;

  @IsInt()
  @Min(0)
  size!: number;
}

export class DirectAttachmentInput {
  /** From the presign route of the same chat. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  key!: string;

  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  size?: number;
}

export class PostDirectMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(DIRECT_CHAT_MAX_TEXT)
  body?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  replyToId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(DIRECT_CHAT_MAX_ATTACHMENTS)
  @ValidateNested({ each: true })
  @Type(() => DirectAttachmentInput)
  attachments?: DirectAttachmentInput[];
}

export class ReadDirectChatDto {
  /** Newest message the person has seen. */
  @IsString()
  @IsNotEmpty()
  messageId!: string;
}

export class UpdateDirectChatDto {
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @IsOptional()
  @IsBoolean()
  muted?: boolean;

  @IsOptional()
  @IsBoolean()
  marked?: boolean;
}
