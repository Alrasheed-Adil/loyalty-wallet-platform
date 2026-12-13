import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

/** Prometheus metrics, scraped from GET /metrics. Business counters sit next to the HTTP ones so one dashboard shows both. */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [this.registry],
  });

  readonly payments = new Counter({
    name: 'payments_total',
    help: 'Card payments by final status',
    labelNames: ['status'],
    registers: [this.registry],
  });

  readonly refunds = new Counter({
    name: 'refunds_halalas_total',
    help: 'Refunded amount in halalas by destination',
    labelNames: ['destination'],
    registers: [this.registry],
  });

  readonly cashback = new Counter({
    name: 'cashback_halalas_total',
    help: 'Cashback credited (earned) and taken back (clawback) in halalas',
    labelNames: ['kind'],
    registers: [this.registry],
  });

  readonly webhooks = new Counter({
    name: 'webhook_events_total',
    help: 'Payment webhook deliveries by outcome',
    labelNames: ['outcome'],
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry });
  }
}
