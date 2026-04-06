import { Transform, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateImageDto {
  @ApiProperty({
    example: 'Homepage hero banner',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @ApiProperty({
    example: 1200,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4000)
  width!: number;

  @ApiProperty({
    example: 800,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4000)
  height!: number;
}
