import {
  SearchParams,
  SearchParamsConstructorProps,
} from '../../shared/domain/repository/search-params';
import { User, UserError, UserRole } from '../domain/user';
import { IUserRepository } from '../domain/user.repository';
import { PasswordHasher } from './password-hasher';

export type CreateUserInput = {
  name: string;
  email: string;
  password: string;
  role?: UserRole;
};
export type UpdateUserInput = Partial<CreateUserInput>;

export class UserUseCases {
  constructor(
    private readonly repository: IUserRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  async create(input: CreateUserInput) {
    User.validatePassword(input.password);
    const user = User.create({
      name: input.name,
      email: input.email,
      role: input.role,
      password_hash: await this.passwords.hash(input.password),
    });
    await this.repository.create(user);
    return user.toJSON();
  }

  async find(id: string) {
    const user = await this.repository.findById(id);
    if (!user) throw new UserError(404, 'Usuário não encontrado.');
    return user.toJSON();
  }

  async search(input: SearchParamsConstructorProps = {}) {
    const result = await this.repository.search(new SearchParams(input));
    return { ...result, items: result.items.map((user) => user.toJSON()) };
  }

  async update(id: string, input: UpdateUserInput) {
    let password_hash: string | undefined;
    if (input.password !== undefined) {
      User.validatePassword(input.password);
      password_hash = await this.passwords.hash(input.password);
    }
    const result = await this.repository.change(id, (user, adminCount) => {
      if (
        user.props.role === 'admin' &&
        input.role === 'cliente' &&
        adminCount <= 1
      ) {
        throw new UserError(
          409,
          'Não é possível alterar o perfil do último administrador.',
        );
      }
      user.update({ ...input, password_hash });
      return user;
    });
    return result!.toJSON();
  }

  async delete(id: string, actorId: string) {
    if (id === actorId)
      throw new UserError(409, 'Não é possível excluir sua própria conta.');
    await this.repository.change(id, (user, adminCount) => {
      if (user.props.role === 'admin' && adminCount <= 1) {
        throw new UserError(
          409,
          'Não é possível excluir o último administrador.',
        );
      }
      return null;
    });
  }
}
