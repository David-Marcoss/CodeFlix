import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import {
  LoginDto,
  RegisterUserDto,
  UpdateAccountDto,
} from '../users-module/users.dto';
import { UserUseCases } from '../../core/user/application/user.use-cases';
import { UserErrorFilter } from '../users-module/user-error.filter';
import type { AuthenticatedRequest } from './user-model';
import { CheckIsClientGuard } from './check-is-client.guard';

@Controller('auth')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    errorHttpStatusCode: 422,
  }),
)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UserUseCases,
  ) {}

  @Post('register')
  @UseFilters(UserErrorFilter)
  register(@Body() input: RegisterUserDto) {
    return this.users.create({
      name: input.name,
      email: input.email,
      password: input.password,
      role: 'cliente',
    });
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() input: LoginDto) {
    return this.auth.login(input);
  }
  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() request: AuthenticatedRequest) {
    return request.user;
  }

  @Patch('me')
  @UseGuards(AuthGuard, CheckIsClientGuard)
  @UseFilters(UserErrorFilter)
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() input: UpdateAccountDto,
  ) {
    const changesCredentials =
      input.email !== request.user.email || input.password !== undefined;
    if (changesCredentials || input.current_password) {
      await this.auth.verifyCurrentPassword(
        request.user.user_id,
        input.current_password ?? '',
      );
    }
    const user = await this.users.update(request.user.user_id, {
      name: input.name,
      email: input.email,
      ...(input.password !== undefined ? { password: input.password } : {}),
    });
    return this.auth.renewSession(user.user_id);
  }
  @UseGuards(AuthGuard)
  @Get()
  authValidation() {
    return { isValid: true };
  }
}
