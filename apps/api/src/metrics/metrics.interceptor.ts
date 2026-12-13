import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    // Use the route pattern (/bookings/:id), not the URL, so ids don't explode the label cardinality.
    const route = req.route?.path ?? 'unknown';
    const end = this.metrics.httpDuration.startTimer({ method: req.method, route });
    return next.handle().pipe(
      tap({
        next: () => end({ status: String(res.statusCode) }),
        error: (err) => end({ status: String(err?.status ?? 500) }),
      }),
    );
  }
}
