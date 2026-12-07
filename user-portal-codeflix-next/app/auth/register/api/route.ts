import { NextRequest } from 'next/server';
import { RegisterSchema } from '@/app/lib/validations/loginSchema';
import {
  authApi,
  authError,
  authResponse,
  checkOrigin,
  readAuthInput,
} from '@/app/lib/auth/server';
import type { PortalUser } from '@/app/lib/auth/types';

export async function POST(request: NextRequest) {
  try {
    checkOrigin(request);
    const { name, email, password } = RegisterSchema.parse(
      await readAuthInput(request)
    );
    const user = await authApi<PortalUser>('register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    return authResponse({ data: user }, 201);
  } catch (error) {
    return authError(error);
  }
}
