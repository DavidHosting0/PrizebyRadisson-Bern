import { Controller, Get } from '@nestjs/common';
import type { NavCountsDto } from '@housekeeping/shared';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { NavCountsService } from './nav-counts.service';

@Controller('nav-counts')
export class NavCountsController {
  constructor(private readonly navCounts: NavCountsService) {}

  /** Any signed-in user; each number is only filled in for pages the user may read. */
  @Get()
  get(@CurrentUser() user: AuthenticatedUser): Promise<NavCountsDto> {
    return this.navCounts.forUser(user);
  }
}
