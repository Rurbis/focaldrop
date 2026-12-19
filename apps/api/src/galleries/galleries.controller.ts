import {
  type CreateGalleryInput,
  CreateGallerySchema,
  type Gallery,
  GalleryIdSchema,
  type GalleryListQuery,
  GalleryListQuerySchema,
  type GalleryListResponse,
  type UpdateGalleryInput,
  UpdateGallerySchema,
} from '@focaldrop/shared';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentMember } from '../auth/decorators/current-member.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { TenantGuard } from '../auth/guards/tenant.guard.js';
import type { Member } from '../auth/interfaces/member.interface.js';
import { GalleriesService } from './galleries.service.js';

@Controller('admin/galleries')
@UseGuards(AuthGuard, TenantGuard, RolesGuard)
@Roles('owner', 'staff')
export class GalleriesController {
  constructor(@Inject(GalleriesService) private readonly galleries: GalleriesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query({ schema: GalleryListQuerySchema }) query: GalleryListQuery,
  ): Promise<GalleryListResponse> {
    return this.galleries.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findById(@Param('id', { schema: GalleryIdSchema }) id: string): Promise<Gallery> {
    return this.galleries.findById(id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @Body({ schema: CreateGallerySchema }) input: CreateGalleryInput,
    @CurrentMember() member: Member,
  ): Promise<Gallery> {
    return this.galleries.create(input, member.id);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  update(
    @Param('id', { schema: GalleryIdSchema }) id: string,
    @Body({ schema: UpdateGallerySchema }) input: UpdateGalleryInput,
  ): Promise<Gallery> {
    return this.galleries.update(id, input);
  }

  @Post(':id/trash')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Roles('owner')
  trash(@Param('id', { schema: GalleryIdSchema }) id: string): Promise<Gallery> {
    return this.galleries.trash(id);
  }
}
