import { NextRequest } from 'next/server';
import { changeFavorite } from '@/app/lib/favorites/server';

type Context = { params: Promise<{ videoId: string }> };

export async function PUT(request: NextRequest, context: Context) {
  return changeFavorite(request, (await context.params).videoId, 'PUT');
}

export async function DELETE(request: NextRequest, context: Context) {
  return changeFavorite(request, (await context.params).videoId, 'DELETE');
}
