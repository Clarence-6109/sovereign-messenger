import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class RelayService {
  private readonly logger = new Logger(RelayService.name);

  getStats() {
    return {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: Date.now(),
    };
  }
}
