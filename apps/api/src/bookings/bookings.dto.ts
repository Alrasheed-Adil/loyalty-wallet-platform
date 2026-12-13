import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: '2027-01-10T09:00:00.000Z' })
  @IsDateString()
  scheduledAt: string;

  @ApiProperty({ example: 'Al Olaya, Riyadh' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  address: string;
}

export class CheckoutDto {
  @ApiProperty({ description: 'Pay as much as possible from the wallet first, then card for the rest' })
  @IsBoolean()
  useWallet: boolean;
}
