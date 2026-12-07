export interface Movie {
  id: string;
  title: string;
  description: string;
  yearLaunched: string;
  link: string;
  castMembers: string[];
  genres: string[];
  categories: { id: string; name: string }[];
  thumbFileURL: string;
  bannerFileURL: string;
  videoFileURL: string;
  trailerFileURL?: string;
  rating: string;
}

export interface PaginatedMovies {
  meta: PaginationMeta;
  data: Movie[];
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  last_page: number;
  total: number;
}

export interface Category {
  category_id: string;
  name: string;
}

export interface ApiVideo {
  id: string;
  title: string;
  description: string;
  year_launched: number;
  rating: string;
  categories: { id: string; name: string }[];
  genres: { id: string; name: string }[];
  cast_members: { id: string; name: string }[];
  thumbnail: string | null;
  thumbnail_half: string | null;
  banner: string | null;
  video: string | null;
  trailer: string | null;
}
