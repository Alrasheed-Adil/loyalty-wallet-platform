import { ApiProperty } from '@nestjs/swagger';
import { RefundDestination } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class RefundDto {
  @ApiProperty({ example: 5000, description: 'Amount in halalas' })
  @IsInt()
  @Min(1)
  amountHalalas: number;

  @ApiProperty({ enum: RefundDestination })
  @IsEnum(RefundDestination)
  destination: RefundDestination;

  @ApiProperty({ example: 'Technician arrived late, partial refund agreed' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}

export class CashbackRuleDto {
  @ApiProperty({ example: 500, description: 'Basis points: 500 = 5%' })
  @IsInt()
  @Min(0)
  @Max(5000)
  percentBps: number;

  @ApiProperty({ example: 2500, description: 'Cap per booking in halalas' })
  @IsInt()
  @Min(0)
  maxPerBookingHalalas: number;

  @ApiProperty()
  @IsBoolean()
  active: boolean;
}
