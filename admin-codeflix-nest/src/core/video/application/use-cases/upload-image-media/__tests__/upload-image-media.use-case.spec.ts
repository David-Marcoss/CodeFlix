import { UnitOfWorkFakeInMemory } from '../../../../../shared/infra/db/sequelize/fake-unit-of-work-sequelise';
import { StorageInMemory } from '../../../../../shared/infra/storage/storage.in-memory';
import { Video } from '../../../../domain/video.aggregate';
import { IVideoRepository } from '../../../../domain/video.repository';
import { UploadImageMediaUseCase } from '../upload-image-media.use-case';

describe('Direct image upload', () => {
  it.each(['banner', 'thumbnail', 'thumbnail_half'] as const)('saves the remote URL for %s', async field => {
    const video = Video.fake().aVideoWithoutMedias().build();
    const storage = new StorageInMemory();
    jest.spyOn(storage, 'store').mockResolvedValue({ url: 'https://res.cloudinary.com/demo/image/upload/image.png' });
    const repo = { getById: jest.fn().mockResolvedValue(video), updateMedia: jest.fn() } as unknown as IVideoRepository;
    const useCase = new UploadImageMediaUseCase(new UnitOfWorkFakeInMemory(), repo, storage);
    await useCase.execute({ video_id: video.video_id.id, field, file: {
      raw_name: 'image.png', data: Buffer.from('image'), mime_type: 'image/png', size: 5,
    } });
    expect(video[field]?.url).toBe('https://res.cloudinary.com/demo/image/upload/image.png');
    expect(repo.updateMedia).toHaveBeenCalledWith(video, field);
  });
});
