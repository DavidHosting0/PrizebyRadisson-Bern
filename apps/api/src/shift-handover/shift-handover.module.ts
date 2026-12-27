import { Module } from '@nestjs/common';
import { PrintModule } from '../print/print.module';
import { HandoverSheetService } from './handover-sheet.service';
import { ShiftHandoverController } from './shift-handover.controller';
import { ShiftHandoverService } from './shift-handover.service';
import { TaskLabelsService } from './task-labels.service';

@Module({
  imports: [PrintModule],
  controllers: [ShiftHandoverController],
  providers: [ShiftHandoverService, HandoverSheetService, TaskLabelsService],
})
export class ShiftHandoverModule {}
