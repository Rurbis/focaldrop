import {
  type Client,
  ClientIdSchema,
  type ClientListResponse,
  type CreateClientInput,
  CreateClientSchema,
  type DeletedClientResponse,
  type UpdateClientInput,
  UpdateClientSchema,
} from '@focaldrop/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { TenantGuard } from '../auth/guards/tenant.guard.js';
import { ClientsService } from './clients.service.js';

@Controller('admin/clients')
@UseGuards(AuthGuard, TenantGuard, RolesGuard)
@Roles('owner', 'staff')
export class ClientsController {
  constructor(@Inject(ClientsService) private readonly clients: ClientsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(): Promise<ClientListResponse> {
    return this.clients.list();
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findById(@Param('id', { schema: ClientIdSchema }) id: string): Promise<Client> {
    return this.clients.findById(id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Body({ schema: CreateClientSchema }) input: CreateClientInput): Promise<Client> {
    return this.clients.create(input);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  update(
    @Param('id', { schema: ClientIdSchema }) id: string,
    @Body({ schema: UpdateClientSchema }) input: UpdateClientInput,
  ): Promise<Client> {
    return this.clients.update(id, input);
  }

  @Delete(':id')
  @Header('Cache-Control', 'no-store')
  @Roles('owner')
  remove(@Param('id', { schema: ClientIdSchema }) id: string): Promise<DeletedClientResponse> {
    return this.clients.remove(id);
  }
}
