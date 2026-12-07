import { SearchParams } from '../../shared/domain/repository/search-params';
import { User } from './user';

export const USER_REPOSITORY = 'UserRepository';
export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(user: User): Promise<void>;
  search(params: SearchParams): Promise<{
    items: User[];
    total: number;
    current_page: number;
    per_page: number;
    last_page: number;
  }>;
  // Lock the current administrators before applying updates/deletions.
  change(
    id: string,
    apply: (user: User, adminCount: number) => User | null,
  ): Promise<User | null>;
}
