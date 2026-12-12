import { Module } from '@nestjs/common';
import { NavCountsController } from './nav-counts.controller';
import { NavCountsService } from './nav-counts.service';

@Module({
  controllers: [NavCountsController],
  providers: [NavCountsService],
})
export class NavCountsModule {}
