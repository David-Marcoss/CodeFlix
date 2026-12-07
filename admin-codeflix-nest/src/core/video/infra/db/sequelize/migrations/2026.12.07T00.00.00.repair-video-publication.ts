import { DataTypes, Op, QueryTypes, Sequelize } from 'sequelize';
import type { MigrationFn } from 'umzug';

const repairTable = 'video_publication_repairs';

export const up: MigrationFn<Sequelize> = async ({ context: sequelize }) => {
  // Keep the exact affected IDs so rollback does not unpublish other videos.
  await sequelize.getQueryInterface().createTable(repairTable, {
    video_id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
  });
  await sequelize.transaction(async (transaction) => {
    const videos = await sequelize.query<{ video_id: string }>(
      `
      SELECT v.video_id FROM videos AS v
      WHERE v.is_published = false
        AND EXISTS (SELECT 1 FROM audio_video_medias m WHERE m.video_id = v.video_id AND m.audio_video_related_field = 'video' AND m.status = 'completed')
        AND EXISTS (SELECT 1 FROM audio_video_medias m WHERE m.video_id = v.video_id AND m.audio_video_related_field = 'trailer' AND m.status = 'completed')
    `,
      { type: QueryTypes.SELECT, transaction },
    );
    if (!videos.length) return;
    const query = sequelize.getQueryInterface();
    await query.bulkInsert(repairTable, videos, { transaction });
    await query.bulkUpdate(
      'videos',
      { is_published: true },
      {
        video_id: { [Op.in]: videos.map((video) => video.video_id) },
      },
      { transaction },
    );
  });
};

export const down: MigrationFn<Sequelize> = async ({ context: sequelize }) => {
  await sequelize.transaction(async (transaction) => {
    const videos = await sequelize.query<{ video_id: string }>(
      `SELECT video_id FROM ${repairTable}`,
      { type: QueryTypes.SELECT, transaction },
    );
    if (videos.length)
      await sequelize.getQueryInterface().bulkUpdate(
        'videos',
        { is_published: false },
        {
          video_id: { [Op.in]: videos.map((video) => video.video_id) },
        },
        { transaction },
      );
  });
  await sequelize.getQueryInterface().dropTable(repairTable);
};
