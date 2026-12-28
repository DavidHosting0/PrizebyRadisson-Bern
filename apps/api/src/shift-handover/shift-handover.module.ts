import { Module } from '@nestjs/common';
import { PrintModule } from '../print/print.module';
import { TranslationModule } from '../translation/translation.module';
import { HandoverNotesService } from './handover-notes.service';
import { HandoverSheetService } from './handover-sheet.service';
import { ShiftHandoverController } from './shift-handover.controller';
import { ShiftHandoverService } from './shift-handover.service';
import { TaskLabelsService } from './task-labels.service';

@Module({
  imports: [PrintModule, TranslationModule],
  controllers: [ShiftHandoverController],
  providers: [ShiftHandoverService, HandoverSheetService, HandoverNotesService, TaskLabelsService],
})
export class ShiftHandoverModule {}
