import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class DirtyRoomTargetDto {
  @IsString()
  userId!: string;

  @IsInt()
  @Min(0)
  count!: number;
}

/** What the supervisor sets for one person, for this day only. */
export class CrewDayRuleDto {
  @IsString()
  userId!: string;

  /** Departures more (or fewer, below zero) than usual. */
  @IsOptional()
  @IsInt()
  @Min(-60)
  @Max(60)
  roomDelta?: number;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  floors?: number[];
}

export class DirtyRoomAssignmentDto {
  @IsString()
  roomId!: string;

  @IsString()
  userId!: string;
}

export class PublicAreaAssignmentDto {
  @IsString()
  publicAreaId!: string;

  @IsString()
  userId!: string;
}

export class RunAutoAssignDto {
  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  workingTodayUserIds?: string[];

  /** @deprecated Prefer restantAssigneeUserIds */
  @IsOptional()
  @IsString()
  restantAssigneeUserId?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  restantAssigneeUserIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  lateShiftUserIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  publicAssigneeUserIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  inspectorUserIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CrewDayRuleDto)
  dayRules?: CrewDayRuleDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DirtyRoomTargetDto)
  dirtyRoomTargets?: DirtyRoomTargetDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DirtyRoomAssignmentDto)
  dirtyRoomAssignments?: DirtyRoomAssignmentDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PublicAreaAssignmentDto)
  publicAreaAssignments?: PublicAreaAssignmentDto[];
}
