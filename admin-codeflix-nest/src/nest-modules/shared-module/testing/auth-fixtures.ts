import { UserModel } from '../../../core/user/infra/db/sequelize/user.model';
import { User } from '../../../core/user/domain/user';
import { ScryptPasswordHasher } from '../../../core/user/infra/passwords/scrypt-password-hasher';

export const AUTH_FIXTURE_IDS = {
  admin: '616a64fa-cb1e-4d5d-9ea1-3c86514ec101',
  cliente: '616a64fa-cb1e-4d5d-9ea1-3c86514ec102',
};
let hash: Promise<string> | undefined;

export async function seedAuthUsers() {
  hash ??= new ScryptPasswordHasher().hash('test-password-123');
  for (const role of ['admin', 'cliente'] as const) {
    const user = User.create({
      name: `Test ${role}`,
      email: `${role}@test.example`,
      role,
      password_hash: await hash,
    });
    user.props.user_id = AUTH_FIXTURE_IDS[role];
    await UserModel.findOrCreate({
      where: { user_id: user.props.user_id },
      defaults: user.props,
    });
  }
}
