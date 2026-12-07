import { NextRequest } from 'next/server';
import {
  authError,
  authResponse,
  checkOrigin,
  clearSession,
} from '@/app/lib/auth/server';

export async function POST(request: NextRequest) {
  try {
    checkOrigin(request);
    return clearSession(authResponse({ data: null }));
  } catch (error) {
    return authError(error);
  }
}
