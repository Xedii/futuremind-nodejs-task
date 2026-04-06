import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseFilePipeBuilder,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';

import { CreateImageDto } from './dto/create-image.dto';
import {
  ImageResponseDto,
  PaginatedImagesResponseDto,
} from './dto/image-response.dto';
import { ListImagesQueryDto } from './dto/list-images-query.dto';
import { ImagesService } from './services/images.service';

@ApiTags('images')
@Controller('images')
export class ImagesController {
  constructor(private readonly imagesService: ImagesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary: 'Upload, resize and persist an image.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'title', 'width', 'height'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        title: {
          type: 'string',
        },
        width: {
          type: 'integer',
          example: 1200,
        },
        height: {
          type: 'integer',
          example: 800,
        },
      },
    },
  })
  @ApiCreatedResponse({
    type: ImageResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Multipart request is malformed or missing required fields.',
  })
  @ApiPayloadTooLargeResponse({
    description: 'Uploaded file exceeds the configured size limit.',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Uploaded file is not a supported single-frame image or the resize request is invalid.',
  })
  async create(
    @UploadedFile(
      new ParseFilePipeBuilder().build({
        fileIsRequired: true,
        errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      }),
    )
    file: Express.Multer.File,
    @Body() dto: CreateImageDto,
  ) {
    return this.imagesService.create(file, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List images with pagination and optional title filter.',
  })
  @ApiOkResponse({
    type: PaginatedImagesResponseDto,
  })
  findMany(@Query() query: ListImagesQueryDto) {
    return this.imagesService.findMany(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a single image by id.',
  })
  @ApiOkResponse({
    type: ImageResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Image not found.',
  })
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.imagesService.findById(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a single image and clean up the stored binary.',
  })
  @ApiNoContentResponse({
    description: 'Image deleted.',
  })
  @ApiNotFoundResponse({
    description: 'Image not found.',
  })
  async deleteById(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.imagesService.deleteById(id);
  }
}
