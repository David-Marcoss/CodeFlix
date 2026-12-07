import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { UserModel } from '../../../../user/infra/db/sequelize/user.model';
import { VideoModel } from '../../../../video/infra/sequelize/video-model';

type FavoriteProps = { user_id: string; video_id: string; created_at: Date };

@Table({ tableName: 'favorites', timestamps: false })
export class FavoriteModel extends Model<FavoriteProps> {
  @ForeignKey(() => UserModel)
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    allowNull: false,
    onDelete: 'CASCADE',
  })
  declare user_id: string;

  @ForeignKey(() => VideoModel)
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    allowNull: false,
    onDelete: 'CASCADE',
  })
  declare video_id: string;

  @Column({ type: DataType.DATE(6), allowNull: false })
  declare created_at: Date;

  @BelongsTo(() => UserModel, { onDelete: 'CASCADE' })
  declare user: UserModel;

  @BelongsTo(() => VideoModel, { onDelete: 'CASCADE' })
  declare video: VideoModel;
}
