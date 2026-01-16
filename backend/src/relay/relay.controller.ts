import { Controller, Get } from '@nestjs/common';
import { RelayService } from './relay.service';

@Controller('relay')
export class RelayController {
  constructor(private readonly relayService: RelayService) {}

  @Get('stats')
  getStats() {
    return this.relayService.getStats();
  }
}
