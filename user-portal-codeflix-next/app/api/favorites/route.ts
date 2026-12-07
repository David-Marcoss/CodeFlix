import { NextRequest } from 'next/server';
import { favoriteIds } from '@/app/lib/favorites/server';

export async function GET(request: NextRequest) {
  return favoriteIds(request);
}
