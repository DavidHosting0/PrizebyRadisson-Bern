import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { PrintJobsService } from './print-jobs.service';
import { PrintStationsService } from './print-stations.service';
import { PairStationDto, ReportJobDto, ReportPrintersDto } from './print.dto';
import { StationKeyGuard, type StationRequest } from './station-key.guard';

/** nginx ends a request after 60 s without an answer; the print computer simply asks again. */
const WAIT_MS = 25_000;
// dist/print and src/print both sit two levels below apps/api.
const PROGRAM = path.resolve(__dirname, '..', '..', 'assets', 'print-station');

/**
 * For the print computer only. It always calls us, never the other way round, so the
 * hotel's network needs no open port. @Public means "no person signed in": every route
 * with data checks the key of the computer instead.
 */
@Controller('print/station')
@Public()
export class PrintStationController {
  constructor(
    private readonly jobs: PrintJobsService,
    private readonly stations: PrintStationsService,
  ) {}

  /** The program and its installer hold no secrets. */
  @Get('install.sh')
  installer(@Res() res: Response) {
    return this.send(res, 'install.sh', 'text/x-shellscript');
  }

  @Get('agent.mjs')
  agent(@Res() res: Response) {
    return this.send(res, 'agent.mjs', 'text/javascript');
  }

  @Get('screen.mjs')
  screen(@Res() res: Response) {
    return this.send(res, 'screen.mjs', 'text/javascript');
  }

  @Get('screen.html')
  screenPage(@Res() res: Response) {
    return this.send(res, 'screen.html', 'text/plain');
  }

  @Get('control.sh')
  control(@Res() res: Response) {
    return this.send(res, 'control.sh', 'text/x-shellscript');
  }

  private async send(res: Response, file: string, type: string): Promise<void> {
    // The files may have Windows line endings in a checkout; bash refuses those.
    const text = (await readFile(path.join(PROGRAM, file), 'utf8')).replace(/\r\n/g, '\n');
    res.setHeader('Content-Type', `${type}; charset=utf-8`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(text);
  }

  @Post('pair')
  @HttpCode(200)
  pair(@Body() dto: PairStationDto) {
    return this.stations.pair(dto.code, dto.version);
  }

  @Get('next')
  @UseGuards(StationKeyGuard)
  async next(@Req() req: StationRequest, @Res() res: Response) {
    const gone = new AbortController();
    res.on('close', () => gone.abort());
    const job = await this.jobs.next(req.station.id, WAIT_MS, gone.signal);
    if (gone.signal.aborted) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ job });
  }

  @Put('printers')
  @UseGuards(StationKeyGuard)
  reportPrinters(@Req() req: StationRequest, @Body() dto: ReportPrintersDto) {
    return this.stations.reportPrinters(req.station.id, dto.printers, dto.version);
  }

  @Post('jobs/:id')
  @HttpCode(204)
  @UseGuards(StationKeyGuard)
  reportJob(@Req() req: StationRequest, @Param('id') id: string, @Body() dto: ReportJobDto) {
    return this.jobs.report(req.station.id, id, dto.status, dto.message);
  }
}
