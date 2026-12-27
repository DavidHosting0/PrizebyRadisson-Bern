import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ReviewAnalyzerModule } from '../review-analyzer/review-analyzer.module';
import { ReviewQrPublicController } from './review-qr-public.controller';
import { ReviewQrController } from './review-qr.controller';
import { ReviewQrService } from './review-qr.service';

@Module({
  imports: [PrismaModule, ReviewAnalyzerModule],
  controllers: [ReviewQrController, ReviewQrPublicController],
  providers: [ReviewQrService],
})
export class ReviewQrModule {}
