import { IsBoolean, Matches } from 'class-validator';

export class ChangeRoomAutoAssignDto {
  @IsBoolean()
  enabled!: boolean;
}

export class KeepRoomDto {
  /** The room the person sees. If it is another one by now, nothing is pinned. */
  @Matches(/^\d{1,4}$/)
  roomNumber!: string;

  @IsBoolean()
  keep!: boolean;
}
