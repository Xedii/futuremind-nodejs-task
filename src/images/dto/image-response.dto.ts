import { ApiProperty } from '@nestjs/swagger';

export class ImageResponseDto {
  @ApiProperty({
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    example:
      'http://localhost:3000/uploads/e761f8a6-acde-4789-a18d-7cece2f95d89.webp',
  })
  url!: string;

  @ApiProperty({
    example: 'Homepage hero banner',
  })
  title!: string;

  @ApiProperty({
    example: 1200,
  })
  width!: number;

  @ApiProperty({
    example: 800,
  })
  height!: number;
}

export class PaginationMetaDto {
  @ApiProperty({
    example: 1,
  })
  page!: number;

  @ApiProperty({
    example: 20,
  })
  limit!: number;

  @ApiProperty({
    example: 42,
  })
  total!: number;

  @ApiProperty({
    example: 3,
  })
  totalPages!: number;
}

export class PaginatedImagesResponseDto {
  @ApiProperty({
    type: [ImageResponseDto],
  })
  data!: ImageResponseDto[];

  @ApiProperty({
    type: PaginationMetaDto,
  })
  meta!: PaginationMetaDto;
}
