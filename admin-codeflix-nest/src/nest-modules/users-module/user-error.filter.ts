import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { UserError } from '../../core/user/domain/user';

@Catch(UserError)
export class UserErrorFilter implements ExceptionFilter {
  catch(error: UserError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(error.status)
      .json({ statusCode: error.status, message: error.message });
  }
}
