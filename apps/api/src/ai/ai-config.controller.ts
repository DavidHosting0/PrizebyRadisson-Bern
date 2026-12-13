import { BadRequestException, Body, Controller, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { AI_MODULE_IDS, type AiModuleId, type UpdateAiConfigInput } from '@housekeeping/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SettingsService } from '../settings/settings.service';
import { AiConfigInputError } from './ai-config.logic';
import { ClaudeService } from './claude.service';

export class UpdateAiConfigDto {
  /** Module id → pasted Claude key. Ids and values are checked in mergeAiConfig. */
  @IsOptional()
  @IsObject()
  keys?: Record<string, string>;

  /** Module id → model class, or null for the default. */
  @IsOptional()
  @IsObject()
  tiers?: Record<string, string | null>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  clear?: string[];
}

export class TestAiKeyDto {
  @IsIn([...AI_MODULE_IDS])
  module!: AiModuleId;
}

/** Claude keys per module (/a/ai). Admins only; keys are never sent back. */
@Controller('settings/ai-config')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AiConfigController {
  constructor(
    private readonly settings: SettingsService,
    private readonly claude: ClaudeService,
  ) {}

  @Get()
  get() {
    return this.settings.getAiConfigMeta();
  }

  @Patch()
  async update(@Body() dto: UpdateAiConfigDto) {
    try {
      return await this.settings.updateAiConfig(dto as UpdateAiConfigInput);
    } catch (e) {
      if (e instanceof AiConfigInputError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /** Free check (no tokens): reads the model info with the module's key. */
  @Post('test')
  @HttpCode(200)
  async test(@Body() dto: TestAiKeyDto) {
    const result = await this.claude.testKey(dto.module);
    const meta = await this.settings.recordAiKeyTest(dto.module, result);
    return { result, meta };
  }
}
