import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RelayModule } from './relay/relay.module';
import { DhtModule } from './dht/dht.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    RelayModule,
    DhtModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
