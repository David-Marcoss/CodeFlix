import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { UserProps, UserRole } from '../../../domain/user';

@Table({ tableName: 'users', timestamps: false })
export class UserModel extends Model<UserProps> {
  @Column({ type: DataType.UUID, primaryKey: true, allowNull: false })
  declare user_id: string;
  @Column({ type: DataType.STRING, allowNull: false })
  declare name: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true })
  declare email: string;
  @Column({ type: DataType.STRING, allowNull: false })
  declare password_hash: string;
  @Column({ type: DataType.STRING(16), allowNull: false })
  declare role: UserRole;
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare credential_version: number;
  @Column({ type: DataType.DATE, allowNull: false })
  declare created_at: Date;
  @Column({ type: DataType.DATE, allowNull: false })
  declare updated_at: Date;
}
