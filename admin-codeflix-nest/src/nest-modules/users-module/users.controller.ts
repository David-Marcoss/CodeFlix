import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { UserUseCases } from '../../core/user/application/user.use-cases';
import { AuthGuard } from '../auth-module/auth.guard';
import { CheckIsAdminGuard } from '../auth-module/check-is-admin.guard';
import type { AuthenticatedRequest } from '../auth-module/user-model';
import { CollectionPresenter } from '../shared-module/collection.presenter';
import { CreateUserDto, SearchUsersDto, UpdateUserDto } from './users.dto';
import { UserErrorFilter } from './user-error.filter';

class UserCollectionPresenter extends CollectionPresenter {
  data: Awaited<ReturnType<UserUseCases['search']>>['items'];
  constructor(output: Awaited<ReturnType<UserUseCases['search']>>) {
    super(output);
    this.data = output.items;
  }
}

@Controller('users')
@UseGuards(AuthGuard, CheckIsAdminGuard)
@UseFilters(UserErrorFilter)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    errorHttpStatusCode: 422,
  }),
)
export class UsersController {
  constructor(private readonly users: UserUseCases) {}
  @Post()
  create(@Body() input: CreateUserDto) {
    return this.users.create(input);
  }
  @Get()
  async search(@Query() input: SearchUsersDto) {
    return new UserCollectionPresenter(await this.users.search(input));
  }
  @Get(':id')
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.find(id);
  }
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateUserDto) {
    return this.users.update(id, input);
  }
  @Delete(':id')
  @HttpCode(204)
  delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.delete(id, request.user.user_id);
  }
}
