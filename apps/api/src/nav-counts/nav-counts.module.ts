import { Module } from '@nestjs/common';
import { RoomsModule } from '../rooms/rooms.module';
import { NavCountsController } from './nav-counts.controller';
import { NavCountsService } from './nav-counts.service';

@Module({
  imports: [RoomsModule],
  controllers: [NavCountsController],
  providers: [NavCountsService],
})
export class NavCountsModule {}
