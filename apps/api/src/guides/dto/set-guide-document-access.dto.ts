import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsString, Matches, ValidateNested } from 'class-validator';
import { GUIDE_CODE } from '../guide-documents';

class GuideDocumentAccessItemDto {
  @IsString()
  @Matches(GUIDE_CODE)
  code!: string;

  @IsBoolean()
  everyone!: boolean;

  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  roleIds!: string[];
}

export class SetGuideDocumentAccessDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GuideDocumentAccessItemDto)
  items!: GuideDocumentAccessItemDto[];
}
