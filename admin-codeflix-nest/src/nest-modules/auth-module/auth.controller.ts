import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { LoginDto, RegisterUserDto } from '../users-module/users.dto';
import { UserUseCases } from '../../core/user/application/user.use-cases';
import { UserErrorFilter } from '../users-module/user-error.filter';
import type { AuthenticatedRequest } from './user-model';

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
  @UseGuards(AuthGuard)
  @Get()
  authValidation() {
    return { isValid: true };
  }
}
