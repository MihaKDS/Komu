import { MediaService } from './media.service';

describe('MediaService', () => {
  const prisma = {
    media: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  let service: MediaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MediaService(prisma as any, {} as any);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a new movie when its TMDB ID is not in Komu', async () => {
    prisma.media.findUnique.mockResolvedValue(null);
    prisma.media.create.mockResolvedValue({ id: 20, tmdbId: 9001 });

    const result = await service.create({
      title: 'New movie', category: 'MOVIE' as any, tmdbId: 9001,
      collectionId: 7, collectionPosition: 2,
    });

    expect(result).toEqual({ id: 20, tmdbId: 9001 });
    expect(prisma.media.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ tmdbId: 9001, mediaCollectionId: 7, collectionPosition: 2 }),
    });
  });

  it('reuses and attaches a standalone movie without replacing its metadata', async () => {
    prisma.media.findUnique.mockResolvedValue({
      id: 11, tmdbId: 9001, title: 'Existing title', mediaCollectionId: null,
    });
    prisma.media.update.mockResolvedValue({ id: 11, mediaCollectionId: 7 });

    const result = await service.create({
      title: 'TMDB title', category: 'MOVIE' as any, tmdbId: 9001,
      collectionId: 7, collectionPosition: 3,
    });

    expect(result).toEqual({ id: 11, mediaCollectionId: 7 });
    expect(prisma.media.update).toHaveBeenCalledWith({
      where: { id: 11 }, data: { mediaCollectionId: 7, collectionPosition: 3 },
    });
    expect(prisma.media.create).not.toHaveBeenCalled();
  });

  it('keeps an existing member unchanged on repeated collection import', async () => {
    const existing = { id: 11, tmdbId: 9001, mediaCollectionId: 7 };
    prisma.media.findUnique.mockResolvedValue(existing);

    const result = await service.create({
      title: 'TMDB title', category: 'MOVIE' as any, tmdbId: 9001,
      collectionId: 7, collectionPosition: 3,
    });

    expect(result).toBe(existing);
    expect(prisma.media.create).not.toHaveBeenCalled();
    expect(prisma.media.update).not.toHaveBeenCalled();
  });
});
