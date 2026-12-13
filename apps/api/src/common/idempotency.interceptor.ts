import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
  UnprocessableEntityException,
  UseInterceptors,
  applyDecorators,
} from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { from, Observable, of, switchMap, catchError, throwError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';

export const IDEMPOTENCY_HEADER = 'idempotency-key';

/**
 * Makes a POST safe to retry. A mobile client that times out and retries "pay" must not charge twice.
 * The first request with a key runs and its response is stored; a retry with the same key and body
 * gets that stored response back; the same key with a different body is rejected.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    const key: string | undefined = req.headers[IDEMPOTENCY_HEADER];
    if (!key || key.length > 100) throw new BadRequestException(`An ${IDEMPOTENCY_HEADER} header (max 100 chars) is required`);

    const userId: string = req.user.id;
    const requestHash = createHash('sha256')
      .update(`${req.method} ${req.originalUrl} ${JSON.stringify(req.body ?? {})}`)
      .digest('hex');

    return from(this.claim(userId, key, requestHash)).pipe(
      switchMap((stored) => {
        if (stored) {
          res.status(stored.status);
          return of(stored.body);
        }
        return next.handle().pipe(
          switchMap((body) =>
            from(
              this.prisma.idempotencyKey.update({
                where: { userId_key: { userId, key } },
                data: { responseStatus: res.statusCode, responseBody: (body ?? null) as Prisma.InputJsonValue },
              }),
            ).pipe(switchMap(() => of(body))),
          ),
          // The request failed: release the key so the client can retry it.
          catchError((err) =>
            from(this.prisma.idempotencyKey.delete({ where: { userId_key: { userId, key } } })).pipe(
              switchMap(() => throwError(() => err)),
            ),
          ),
        );
      }),
    );
  }

  /** Returns the stored response for a replay, or null when this request has claimed the key and should run. */
  private async claim(userId: string, key: string, requestHash: string): Promise<{ status: number; body: unknown } | null> {
    try {
      await this.prisma.idempotencyKey.create({ data: { userId, key, requestHash } });
      return null;
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    }
    const existing = await this.prisma.idempotencyKey.findUniqueOrThrow({ where: { userId_key: { userId, key } } });
    if (existing.requestHash !== requestHash) {
      throw new UnprocessableEntityException('This idempotency key was already used with a different request');
    }
    if (existing.responseStatus == null) throw new ConflictException('A request with this idempotency key is still in progress');
    return { status: existing.responseStatus, body: existing.responseBody };
  }
}

export const IDEMPOTENT = 'idempotent';
export const Idempotent = () =>
  applyDecorators(
    SetMetadata(IDEMPOTENT, true),
    ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Unique per logical operation, e.g. a UUID' }),
    UseInterceptors(IdempotencyInterceptor),
  );
