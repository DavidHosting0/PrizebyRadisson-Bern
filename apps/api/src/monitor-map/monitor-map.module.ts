import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { DataKeysModule } from '../data-keys/data-keys.module';
import { AviationService } from './aviation.service';
import { GeocodingService } from './geocoding.service';
import { MonitorMapController } from './monitor-map.controller';
import { MonitorMapScheduler } from './monitor-map.scheduler';
import { MonitorMapService } from './monitor-map.service';
import { NewsAnalysisService } from './news-analysis.service';
import { NewsIngestService } from './news-ingest.service';
import { PoliceIngestService } from './police-ingest.service';
import { TransitService } from './transit/transit.service';
import { TrafficService } from './traffic/traffic.service';
import { VehiclesService } from './vehicles/vehicles.service';

@Module({
  imports: [SettingsModule, DataKeysModule],
  controllers: [MonitorMapController],
  providers: [
    MonitorMapService,
    MonitorMapScheduler,
    NewsIngestService,
    PoliceIngestService,
    NewsAnalysisService,
    GeocodingService,
    AviationService,
    TransitService,
    VehiclesService,
    TrafficService,
  ],
})
export class MonitorMapModule {}
