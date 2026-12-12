import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  DATA_KEY_TEST_TARGETS,
  type DataKeyTestTarget,
  type UpdateDataKeysInput,
} from '@housekeeping/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SettingsService } from '../settings/settings.service';
import { DataKeyInputError } from './data-keys.logic';
import { DataKeyTesterService } from './data-key-tester.service';

export class UpdateDataKeysDto {
  /** Key id → pasted value. Ids and values are checked in mergeDataKeys. */
  @IsOptional()
  @IsObject()
  values?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  clear?: string[];
}

export class TestDataKeyDto {
  @IsIn([...DATA_KEY_TEST_TARGETS])
  target!: DataKeyTestTarget;
}

/** API keys for outside data sources. Admins only; values are never sent back. */
@Controller('data-keys')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class DataKeysController {
  constructor(
    private readonly settings: SettingsService,
    private readonly tester: DataKeyTesterService,
  ) {}

  @Get()
  get() {
    return this.settings.getDataKeysMeta();
  }

  @Patch()
  async update(@Body() dto: UpdateDataKeysDto) {
    try {
      return await this.settings.updateDataKeys(dto as UpdateDataKeysInput);
    } catch (e) {
      if (e instanceof DataKeyInputError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  @Post('test')
  @HttpCode(200)
  test(@Body() dto: TestDataKeyDto) {
    return this.tester.test(dto.target);
  }
}
