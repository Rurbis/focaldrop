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

import { AuthGuard } from '../../auth/auth.guard.js';
import { Roles } from '../../auth/roles.decorator.js';
import { RolesGuard } from '../../auth/roles.guard.js';
import { TenantGuard } from '../../auth/tenant.guard.js';
import { CLIENTS_ROUTE } from '../constants/clients.constants.js';
import { ZodValidationPipe } from '../pipes/zod-validation.pipe.js';
import { ClientsService } from '../services/clients.service.js';

@Controller(CLIENTS_ROUTE)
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
  findById(@Param('id', new ZodValidationPipe(ClientIdSchema)) id: string): Promise<Client> {
    return this.clients.findById(id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @Body(new ZodValidationPipe(CreateClientSchema)) input: CreateClientInput,
  ): Promise<Client> {
    return this.clients.create(input);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  update(
    @Param('id', new ZodValidationPipe(ClientIdSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateClientSchema)) input: UpdateClientInput,
  ): Promise<Client> {
    return this.clients.update(id, input);
  }

  @Delete(':id')
  @Header('Cache-Control', 'no-store')
  @Roles('owner')
  remove(
    @Param('id', new ZodValidationPipe(ClientIdSchema)) id: string,
  ): Promise<DeletedClientResponse> {
    return this.clients.remove(id);
  }
}
