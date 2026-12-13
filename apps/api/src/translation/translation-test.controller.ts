import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { IsIn, IsString, Matches, MaxLength } from 'class-validator';
import { SUPPORTED_LOCALES, type AiTranslateTestResult, type SupportedLocale } from '@housekeeping/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { TranslationService } from './translation.service';

/** Longest test text; chat messages are much shorter. */
export const TRANSLATE_TEST_MAX_LENGTH = 1000;

export class TranslateTestDto {
  @IsString()
  @MaxLength(TRANSLATE_TEST_MAX_LENGTH)
  @Matches(/\S/, { message: 'Bitte einen Text eingeben.' })
  text!: string;

  @IsIn([...SUPPORTED_LOCALES])
  target!: SupportedLocale;
}

/** Chat translation test on /a/ai. Admins only; nothing is stored or posted to the chat. */
@Controller('settings/ai-config')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class TranslationTestController {
  constructor(private readonly translation: TranslationService) {}

  @Post('translate-test')
  @HttpCode(200)
  translateTest(@Body() dto: TranslateTestDto): Promise<AiTranslateTestResult> {
    return this.translation.testChatTranslation(dto.text, dto.target);
  }
}
