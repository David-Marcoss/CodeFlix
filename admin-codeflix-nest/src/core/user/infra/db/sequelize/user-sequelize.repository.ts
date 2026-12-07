import { Op, UniqueConstraintError } from 'sequelize';
import { SearchParams } from '../../../../shared/domain/repository/search-params';
import { User, UserError } from '../../../domain/user';
import { IUserRepository } from '../../../domain/user.repository';
import { UserModel } from './user.model';

export class UserSequelizeRepository implements IUserRepository {
  constructor(private readonly model: typeof UserModel) {}

  async findById(id: string) {
    const model = await this.model.findByPk(id);
    return model ? new User(model.get({ plain: true })) : null;
  }

  async findByEmail(email: string) {
    const model = await this.model.findOne({
      where: { email: User.normalizeEmail(email) },
    });
    return model ? new User(model.get({ plain: true })) : null;
  }

  async create(user: User) {
    try {
      await this.model.create(user.props);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async search(params: SearchParams) {
    const { page, per_page, filter, sort, sort_dir } = params;
    const field = ['name', 'email', 'role', 'created_at'].includes(sort ?? '')
      ? sort!
      : 'created_at';
    const { rows, count } = await this.model.findAndCountAll({
      where: filter
        ? {
            [Op.or]: [
              { name: { [Op.like]: `%${filter}%` } },
              { email: { [Op.like]: `%${filter}%` } },
            ],
          }
        : undefined,
      order: [
        [field, sort_dir ?? 'desc'],
        ['user_id', 'asc'],
      ],
      limit: per_page,
      offset: (page - 1) * per_page,
    });
    return {
      items: rows.map((row) => new User(row.get({ plain: true }))),
      total: count,
      current_page: page,
      per_page,
      last_page: Math.ceil(count / per_page),
    };
  }

  async change(
    id: string,
    apply: (user: User, adminCount: number) => User | null,
  ) {
    try {
      return await this.model.sequelize!.transaction(async (transaction) => {
        // A locking read counts current rows, including concurrent committed changes.
        const admins = await this.model.findAll({
          where: { role: 'admin' },
          order: [['user_id', 'asc']],
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        const model = await this.model.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!model) throw new UserError(404, 'Usuário não encontrado.');
        const user = apply(new User(model.get({ plain: true })), admins.length);
        if (user) await model.update(user.props, { transaction });
        else await model.destroy({ transaction });
        return user;
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  private rethrow(error: unknown): never {
    if (error instanceof UniqueConstraintError)
      throw new UserError(409, 'E-mail já cadastrado.');
    throw error;
  }
}
