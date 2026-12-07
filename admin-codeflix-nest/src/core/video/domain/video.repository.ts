import { CategoryId } from '../../category/domain/category.aggregate';
import { CastMemberId } from '../../cast-member/domain/cast-member.aggregate';
import { GenreId } from '../../genre/domain/genre.aggregate';
import { ISearchableRepository } from '../../shared/domain/repository/repository-interface';
import {
  SearchParams,
  SearchParamsConstructorProps,
} from '../../shared/domain/repository/search-params';
import { SearchResult } from '../../shared/domain/repository/search-result';
import { Video, VideoId } from './video.aggregate';

export type VideoFilter = {
  is_published?: boolean;
  title?: string;
  categories_id?: CategoryId[];
  genres_id?: GenreId[];
  cast_members_id?: CastMemberId[];
};

export class VideoSearchParams extends SearchParams<VideoFilter> {
  private constructor(props: SearchParamsConstructorProps<VideoFilter> = {}) {
    super(props);
  }

  static create(
    props: Omit<SearchParamsConstructorProps<VideoFilter>, 'filter'> & {
      filter?: VideoFilter;
    } = {},
  ) {
    const categories_id = props.filter?.categories_id?.map((c) => {
      return c instanceof CategoryId ? c : new CategoryId(c);
    });

    const genres_id = props.filter?.genres_id?.map((g) => {
      return g instanceof GenreId ? g : new GenreId(g);
    });

    const cast_members_id = props.filter?.cast_members_id?.map((cm) => {
      return cm instanceof CastMemberId ? cm : new CastMemberId(cm);
    });

    return new VideoSearchParams({
      ...props,
      filter: {
        is_published: props.filter?.is_published,
        title: props.filter?.title,
        categories_id,
        genres_id,
        cast_members_id,
      },
    });
  }

  get filter(): VideoFilter | null {
    return this._filter ?? null;
  }

  protected set filter(value: VideoFilter | null) {
    const _value =
      !value || (value as unknown) === '' || typeof value !== 'object'
        ? null
        : value;

    const filter = {
      ...(typeof _value?.is_published === 'boolean' && {
        is_published: _value.is_published,
      }),
      ...(_value?.title && { title: `${_value.title}` }),
      ...(_value?.categories_id &&
        _value?.categories_id.length && {
          categories_id: _value.categories_id,
        }),
      ...(_value?.genres_id &&
        _value?.genres_id.length && { genres_id: _value.genres_id }),
      ...(_value?.cast_members_id &&
        _value?.cast_members_id.length && {
          cast_members_id: _value.cast_members_id,
        }),
    };

    this._filter = Object.keys(filter).length === 0 ? null : filter;
  }
}

export class VideoSearchResult extends SearchResult<Video> {}

export interface IVideoRepository extends ISearchableRepository<
  Video,
  VideoId,
  VideoFilter,
  VideoSearchParams,
  VideoSearchResult
> {
  updateMedia(
    entity: Video,
    field: 'banner' | 'thumbnail' | 'thumbnail_half' | 'video' | 'trailer',
  ): Promise<void>;
}
