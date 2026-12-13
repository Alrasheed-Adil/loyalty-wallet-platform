import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { Idempotent } from '../common/idempotency.interceptor';
import { CashbackRuleDto, RefundDto } from './admin.dto';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('bookings')
  bookings() {
    return this.admin.listBookings();
  }

  @Post('bookings/:id/complete')
  @HttpCode(200)
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.complete(id);
  }

  @Post('bookings/:id/refunds')
  @Idempotent()
  refund(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RefundDto) {
    return this.admin.refund(user, id, dto);
  }

  @Get('cashback-rule')
  rule() {
    return this.admin.activeRule();
  }

  @Put('cashback-rule')
  setRule(@Body() dto: CashbackRuleDto) {
    return this.admin.setRule(dto);
  }

  @Get('ledger/trial-balance')
  trialBalance() {
    return this.admin.trialBalance();
  }
}
