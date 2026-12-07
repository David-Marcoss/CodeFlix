import { randomUUID } from 'node:crypto';
import { isEmail } from 'class-validator';

export type UserRole = 'admin' | 'cliente';
export type UserProps = {
  user_id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  credential_version: number;
  created_at: Date;
  updated_at: Date;
};

export class UserError extends Error {
  constructor(
    public readonly status: 404 | 409 | 422,
    message: string,
  ) {
    super(message);
  }
}

export class User {
  readonly props: UserProps;

  constructor(props: UserProps) {
    this.props = { ...props };
  }

  static normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }

  static validatePassword(password: string) {
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      throw new UserError(422, 'A senha deve ter entre 8 e 128 caracteres.');
    }
  }

  static create(input: {
    name: string;
    email: string;
    password_hash: string;
    role?: UserRole;
  }) {
    const now = new Date();
    const user = new User({
      ...input,
      user_id: randomUUID(),
      role: input.role ?? 'cliente',
      credential_version: 1,
      created_at: now,
      updated_at: now,
    });
    user.update({ name: input.name, email: input.email });
    return user;
  }

  update(input: {
    name?: string;
    email?: string;
    role?: UserRole;
    password_hash?: string;
  }) {
    if (input.name !== undefined) this.props.name = input.name.trim();
    if (input.email !== undefined)
      this.props.email = User.normalizeEmail(input.email);
    if (input.role !== undefined) this.props.role = input.role;
    if (!this.props.name || this.props.name.length > 255) {
      throw new UserError(
        422,
        'O nome é obrigatório e deve ter até 255 caracteres.',
      );
    }
    if (!isEmail(this.props.email) || this.props.email.length > 255) {
      throw new UserError(422, 'Informe um e-mail válido.');
    }
    if (!['admin', 'cliente'].includes(this.props.role)) {
      throw new UserError(422, 'Perfil inválido.');
    }
    if (input.password_hash !== undefined) {
      this.props.password_hash = input.password_hash;
      this.props.credential_version++;
    }
    this.props.updated_at = new Date();
  }

  toJSON() {
    const { user_id, name, email, role, created_at, updated_at } = this.props;
    return { user_id, name, email, role, created_at, updated_at };
  }
}
