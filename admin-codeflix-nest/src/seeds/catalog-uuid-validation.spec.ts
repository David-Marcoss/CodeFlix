import { randomUUID } from 'node:crypto';
import { validateSync } from 'class-validator';
import { CreateGenreInput } from '../core/genre/application/use-cases/create-genre/create-genre.input';
import { UpdateGenreInput } from '../core/genre/application/use-cases/update-genre/update-genre.input';
import { CreateVideoInput } from '../core/video/application/use-cases/create-video/create-video.input';
import { UpdateVideoInput } from '../core/video/application/use-cases/update-genre/update-video.input';
import { RatingValues } from '../core/video/domain/rating.vo';
import { catalogSeedId } from './catalog.seed';

const v4 = randomUUID();
const v5 = catalogSeedId('category', 'Drama');
const validVideo = {
  title: 'Filme',
  description: 'Descrição',
  year_launched: 2026,
  duration: 90,
  rating: RatingValues.RL,
  is_opened: true,
};

function inputs(ids: string[]) {
  const relations = {
    categories_id: ids,
    genres_id: ids,
    cast_members_id: ids,
  };
  return [
    new CreateVideoInput({ ...validVideo, ...relations }),
    new UpdateVideoInput({
      video_id: catalogSeedId('video', '1'),
      ...relations,
    }),
    new CreateGenreInput({ name: 'Drama', categories_id: ids }),
    new UpdateGenreInput({
      genre_id: catalogSeedId('genre', 'Drama'),
      categories_id: ids,
    }),
  ];
}

describe('Seed UUID compatibility in video and genre inputs', () => {
  it.each([
    ['v4', [v4]],
    ['v5', [v5]],
    ['mixed versions', [v4, v5]],
  ])('accepts %s relationship IDs in create and update', (_label, ids) => {
    for (const input of inputs(ids)) {
      expect(validateSync(input)).toEqual([]);
    }
  });

  it.each([
    ['malformed', 'invalid-id'],
    ['legacy numeric', '103'],
    ['v1', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'],
    ['v7', '019535d9-3df7-7000-8000-000000000001'],
  ])(
    'rejects %s relationship IDs, including mixed valid/invalid arrays',
    (_label, invalid) => {
      for (const input of inputs([v4, v5, invalid])) {
        const fields = validateSync(input).map((error) => error.property);
        expect(fields).toContain('categories_id');
        if (
          input instanceof CreateVideoInput ||
          input instanceof UpdateVideoInput
        ) {
          expect(fields).toEqual(
            expect.arrayContaining(['genres_id', 'cast_members_id']),
          );
        }
      }
    },
  );

  it.each([v4, catalogSeedId('genre', 'Drama')])(
    'accepts a v4/v5 genre ID for updates: %s',
    (id) => {
      expect(validateSync(new UpdateGenreInput({ genre_id: id }))).toEqual([]);
    },
  );

  it('keeps optional update relationships optional', () => {
    expect(
      validateSync(
        new UpdateVideoInput({ video_id: catalogSeedId('video', '1') }),
      ),
    ).toEqual([]);
  });

  it('still rejects scalar values in array fields', () => {
    for (const input of inputs([v5])) {
      Object.assign(input, { categories_id: v5 });
      expect(
        validateSync(input).find((error) => error.property === 'categories_id')
          ?.constraints,
      ).toHaveProperty('isArray');
    }
  });
});
