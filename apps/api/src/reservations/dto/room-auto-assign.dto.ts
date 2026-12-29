import { IsBoolean, IsOptional, Matches } from 'class-validator';

export class ChangeRoomAutoAssignDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** Starts it for real after the time of only showing. */
  @IsOptional()
  @IsBoolean()
  live?: boolean;
}

export class KeepRoomDto {
  /** The room the person sees. If it is another one by now, nothing is pinned. */
  @Matches(/^\d{1,4}$/)
  roomNumber!: string;

  @IsBoolean()
  keep!: boolean;
}
