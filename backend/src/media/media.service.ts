import {   BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TradeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PublicCopyDto } from '../copy/dto/public-copy.dto';
import { CreateMediaDto } from './dto/create-media.dto';
import { TmdbService } from '../tmdb/tmdb.service';
import { UpdateMediaDto } from './dto/update-media.dto';

const RESERVED_TRADE_STATUSES = [TradeStatus.ACCEPTED, TradeStatus.RENTING];

@Injectable()
export class MediaService {
  constructor(private prisma: PrismaService, private tmdb: TmdbService) {}

  async findAll() {
    const media = await this.prisma.media.findMany({
      include: {
        mediaCollection: {
          select: {
            id: true,
            title: true,
            tmdbId: true,
            poster: true,
          },
        },
      },
    });

    return this.addCopyCounts(media);
  }

  async create(dto: CreateMediaDto) {
    const collectionCategory = dto.category;

    // If the DTO carries TMDb collection info, upsert the MediaCollection and link it
    let mediaCollectionId: number | undefined = dto.collectionId ?? undefined;
    let upsertedCollection: any = null;
    if (!mediaCollectionId && (dto as any).mediaCollection) {
      const mc = (dto as any).mediaCollection;
      if (mc.tmdbId) {
        upsertedCollection = await this.prisma.mediaCollection.upsert({
          where: { tmdbId: mc.tmdbId },
          update: {
            title: mc.title ?? undefined,
            poster: mc.poster ?? undefined,
            category: collectionCategory,
          },
          create: {
            tmdbId: mc.tmdbId,
            title: mc.title ?? 'Collection',
            poster: mc.poster ?? null,
            category: collectionCategory,
          },
        });
        mediaCollectionId = upsertedCollection.id;
      } else if (mc.title) {
        const existing = await this.prisma.mediaCollection.findFirst({ where: { title: mc.title } });
        if (existing) {
          mediaCollectionId = existing.id;
          upsertedCollection = existing;
        } else {
          const created = await this.prisma.mediaCollection.create({ data: { title: mc.title, poster: mc.poster ?? null, category: collectionCategory } });
          mediaCollectionId = created.id;
          upsertedCollection = created;
        }
      }
    }

    const createData: any = {
      title: dto.title.trim(),
      author: dto.author?.trim() || null,
      description: dto.description?.trim() || null,
      releaseYear: dto.releaseYear ?? null,
      poster: dto.poster?.trim() || null,
      category: dto.category,
      tmdbId: dto.tmdbId ?? undefined,
      genres: dto.genres ?? [],
      languages: dto.languages ?? [],
      collectionPosition: dto.collectionPosition ?? null,
    };
    if (mediaCollectionId) {
      createData.mediaCollectionId = mediaCollectionId;
    }

    // Collection imports are repeatable: reuse an existing TMDB movie and only
    // attach it when it is currently standalone. Never overwrite its metadata.
    if (dto.tmdbId) {
      const existingMedia = await this.prisma.media.findUnique({
        where: { tmdbId: dto.tmdbId },
      });
      if (existingMedia) {
        if (
          mediaCollectionId &&
          existingMedia.mediaCollectionId !== mediaCollectionId
        ) {
          if (existingMedia.mediaCollectionId !== null) {
            throw new BadRequestException(
              'This media item already belongs to another collection.',
            );
          }
          return this.prisma.media.update({
            where: { id: existingMedia.id },
            data: {
              mediaCollectionId,
              collectionPosition: dto.collectionPosition ?? null,
            },
          });
        }
        return existingMedia;
      }
    }

    const createdMedia = await this.prisma.media.create({ data: createData });

    // If requested, import other movies from the TMDb collection (best-effort matching by title/releaseYear)
    if ((dto as any).importCollectionMembers && upsertedCollection && upsertedCollection.tmdbId) {
      try {
        const collection = await this.tmdb.getCollection(upsertedCollection.tmdbId);
        if (collection && Array.isArray(collection.parts)) {
          // Sort by release_date ascending so collectionPosition reflects chronological order
          const sortedParts = [...collection.parts].sort((a, b) => {
            const yearA = a.release_date ? Number(a.release_date.slice(0, 4)) : 9999;
            const yearB = b.release_date ? Number(b.release_date.slice(0, 4)) : 9999;
            return yearA - yearB;
          });

          const ops: any[] = [];
          for (let i = 0; i < sortedParts.length; i++) {
            const part = sortedParts[i];
            const year = part.release_date ? Number(part.release_date.slice(0, 4)) : dto.releaseYear || new Date().getFullYear();
            const matchByTmdbId = part.id ? { tmdbId: part.id } : undefined;
            const matchByTitleYear = { title: part.title, releaseYear: year };
            const existing = await this.prisma.media.findFirst({
              where: matchByTmdbId
                ? {
                    OR: [matchByTmdbId, matchByTitleYear],
                  }
                : matchByTitleYear,
            });

            if (existing) {
              const updateData: any = {
                mediaCollectionId,
                collectionPosition: i + 1,
              };
              if (!existing.tmdbId && part.id) {
                updateData.tmdbId = part.id;
              }
              ops.push(this.prisma.media.update({ where: { id: existing.id }, data: updateData }));
            } else {
              ops.push(
                this.prisma.media.create({
                  data: {
                    title: part.title,
                    description: '',
                    releaseYear: year,
                    poster: part.poster_path ? `https://image.tmdb.org/t/p/w342${part.poster_path}` : null,
                    category: 'MOVIE',
                    languages: part.original_language ? [part.original_language] : [],
                    genres: part.genre_ids ? part.genre_ids.map((id: number) => `Genre ${id}`) : [],
                    tmdbId: part.id,
                    mediaCollectionId,
                    collectionPosition: i + 1,
                  },
                }),
              );
            }
          }
          if (ops.length) await this.prisma.$transaction(ops);
        }
      } catch (err) {
        // If TMDb fetch fails, ignore and return created media; admin can import later
        console.error('Failed to import collection members', err);
      }
    }

    return createdMedia;
  }
  async update(
    id: number,
    dto: UpdateMediaDto,
  ) {
    const media =
      await this.prisma.media.findUnique({
        where: {
          id,
        },
      });

    if (!media) {
      throw new NotFoundException(
        'Media not found',
      );
    }


    /*
    * Prevent duplicate TMDB IDs.
    */
    if (
      dto.tmdbId !== undefined &&
      dto.tmdbId !== null
    ) {
      const existing =
        await this.prisma.media.findFirst({
          where: {
            tmdbId: dto.tmdbId,

            NOT: {
              id,
            },
          },
        });

      if (existing) {
        throw new BadRequestException(
          'Another media item already uses this TMDB ID.',
        );
      }
    }


    return this.prisma.media.update({
      where: {
        id,
      },

      data: {
        title:
          dto.title !== undefined
            ? dto.title.trim()
            : undefined,

        author:
          dto.author !== undefined
            ? dto.author?.trim() || null
            : undefined,

        description:
          dto.description !== undefined
            ? dto.description?.trim() || null
            : undefined,

        releaseYear:
          dto.releaseYear !== undefined
            ? dto.releaseYear
            : undefined,

        poster:
          dto.poster !== undefined
            ? dto.poster?.trim() || null
            : undefined,

        category:
          dto.category !== undefined
            ? dto.category
            : undefined,

        tmdbId:
          dto.tmdbId !== undefined
            ? dto.tmdbId
            : undefined,

        genres:
          dto.genres !== undefined
            ? dto.genres
            : undefined,

        languages:
          dto.languages !== undefined
            ? dto.languages
            : undefined,
      },

      include: {
        mediaCollection: {
          select: {
            id: true,
            title: true,
            tmdbId: true,
            poster: true,
          },
        },
      },
    });
  }
  async findOne(id: number, userId?: number) {
    const media = await this.prisma.media.findUnique({
      where: { id },
      include: {
        mediaCollection: {
          select: {
            id: true,
            title: true,
            tmdbId: true,
            poster: true,
          },
        },
      },
    });

    if (!media) {
      throw new NotFoundException();
    }

    const copies = await this.prisma.copy.findMany({
      where: {
        mediaId: id,
        archivedAt: null,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            city: true,
          },
        },
        boxSet: {
          select: {
            id: true,
            title: true,
            name: true,
            listingNote: true,
            canSell: true,
            sellPrice: true,
            canRent: true,
            _count: {
              select: {
                copies: true,
              },
            },
          },
        },
        tradeItems: {
          where: {
            trade: {
              status: {
                in: RESERVED_TRADE_STATUSES,
              },
            },
          },
          orderBy: {
            trade: {
              updatedAt: 'desc',
            },
          },
          take: 1,
          include: {
            trade: {
              select: {
                id: true,
                status: true,
                type: true,
              },
            },
          },
        },
      },
    });

    // If this media belongs to a collection, load the other medias in that collection
    let collectionMedias: Array<{ id: number; title: string; poster: string | null; collectionPosition: number | null; releaseYear: number | null }> = [];
    if (media.mediaCollectionId) {
      collectionMedias = await this.prisma.media.findMany({
        where: { mediaCollectionId: media.mediaCollectionId },
        orderBy: [
          { collectionPosition: 'asc' },
          { releaseYear: 'asc' },
          { title: 'asc' },
        ],
        select: { id: true, title: true, collectionPosition: true, poster: true, releaseYear: true },
      });
    }

    const myCopies = userId
      ? copies
          .filter((c) => c.userId === userId)
          .map((copy) => ({
            ...copy,
            activeTrade: copy.tradeItems[0]?.trade ?? null,
          }))
      : [];

      const otherCopies: PublicCopyDto[] = copies
        .filter(
          c =>
            c.userId !== userId &&
            c.tradeItems.length === 0 &&
            (c.canSell || c.canRent || c.boxSet?.canRent || c.boxSet?.canSell)
        )
      .map((copy) => ({
        id: copy.id,

        edition: copy.edition,
        includesBluRay: copy.includesBluRay,
        volumes: copy.volumes,

        condition: copy.condition,
        listingNote: copy.listingNote,

        canSell: copy.canSell,
        sellPrice: copy.sellPrice,

        canRent: copy.canRent,

        boxSet: copy.boxSet
          ? {
              id: copy.boxSet.id,
              title: copy.boxSet.title,
              name: copy.boxSet.name,
              listingNote: copy.boxSet.listingNote,
              canSell: copy.boxSet.canSell,
              sellPrice: copy.boxSet.sellPrice,
              canRent: copy.boxSet.canRent,
            }
          : null,

        owner: {
          username: copy.user.username,
          city: copy.user.city,
        },
      }));
      
      const otherOwnersCount = otherCopies.length;

    return {
      media,
      myCopies,
      otherOwnersCount,
      otherCopies,
      collection: media.mediaCollectionId
        ? {
            id: media.mediaCollectionId,
            title: media.mediaCollection?.title ?? null,
            medias: collectionMedias,
          }
        : null,
    };
  }

  async search(query: string) {
    const media = await this.prisma.media.findMany({
      where: {
        title: {
          contains: query,
          mode: 'insensitive',
        },
      },
      orderBy: {
        title: 'asc',
      },
      take: 20,
      include: {
        mediaCollection: {
          select: {
            id: true,
            title: true,
            tmdbId: true,
            poster: true,
          },
        },
      },
    });

    return this.addCopyCounts(media);
  }
async remove(id: number) {

  const media =
    await this.prisma.media.findUnique({
      where: {
        id,
      },

      include: {
        copies: {
          select: {
            id: true,
          },
        },

        mediaCollection: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });


  if (!media) {
    throw new NotFoundException(
      'Media not found',
    );
  }


  /*
   * Do not delete media that has copies.
   *
   * Copies can be connected to trades.
   */
  if (media.copies.length > 0) {
    throw new BadRequestException(
      'Cannot delete media that has copies. Remove or archive the copies first.',
    );
  }


  return this.prisma.media.delete({
    where: {
      id,
    },
  });
}
  async findSellerListings(username: string) {
    const seller = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        city: true,
      },
    });

    if (!seller) {
      throw new NotFoundException();
    }

    const copies = await this.prisma.copy.findMany({
      where: {
        userId: seller.id,
        tradeItems: {
          none: {
            trade: {
              status: {
                in: RESERVED_TRADE_STATUSES,
              },
            },
          },
        },
        OR: [
          { canSell: true },
          { canRent: true },
          { boxSet: { is: { canSell: true } } },
          { boxSet: { is: { canRent: true } } },
        ],
      },
      include: {
        media: {
          include: {
            mediaCollection: {
              select: {
                id: true,
                title: true,
                tmdbId: true,
                poster: true,
              },
            },
          },
        },
        boxSet: {
          select: {
            id: true,
            title: true,
            name: true,
            listingNote: true,
            canSell: true,
            sellPrice: true,
            canRent: true,
            _count: {
              select: {
                copies: true,
              },
            },
          },
        },
      },
    });

    const saleItems: any[] = [];
    const rentItems: any[] = [];
    const boxGroups = new Map<string, any>();

    const buildMediaShape = (media: any) => ({
      id: media.id,
      title: media.title,
      description: media.description,
      releaseYear: media.releaseYear,
      poster: media.poster,
      category: media.category,
      mediaCollectionId: media.mediaCollectionId,
      collectionPosition: media.collectionPosition,
      mediaCollection: media.mediaCollection
        ? {
            id: media.mediaCollection.id,
            title: media.mediaCollection.title,
            tmdbId: media.mediaCollection.tmdbId,
            poster: media.mediaCollection.poster,
          }
        : null,
    });

    const pushBoxGroup = (copy: any, listingType: 'SELL' | 'RENT') => {
      if (!copy.boxSet) return;
      const key = `${listingType}-${copy.boxSet.id}`;
      if (!boxGroups.has(key)) {
        boxGroups.set(key, {
          key,
          type: 'boxSet',
          listingType,
          boxSetId: copy.boxSet.id,
          title: copy.boxSet.name || copy.boxSet.title || copy.media.title,
          poster: copy.media.poster,
          category: copy.media.category,
          releaseYear: copy.media.releaseYear,
          boxSet: {
            id: copy.boxSet.id,
            title: copy.boxSet.title,
            name: copy.boxSet.name,
            listingNote: copy.boxSet.listingNote,
            canSell: copy.boxSet.canSell,
            sellPrice: copy.boxSet.sellPrice,
            canRent: copy.boxSet.canRent,
            copyCount: copy.boxSet._count?.copies ?? 0,
          },
          copyIds: [],
          mediaTitles: [],
          mediaCount: 0,
          formats: {
            DVD: 0,
            BLURAY: 0,
            UHD_4K: 0,
          },
          price: listingType === 'SELL' ? copy.boxSet.sellPrice : copy.boxSet.deposit,
          deposit: listingType === 'RENT' ? copy.boxSet.deposit : null,
        });
      }

      const group = boxGroups.get(key);
      group.copyIds.push(copy.id);
      group.mediaTitles.push(copy.media.title);
      group.mediaCount = group.copyIds.length;
      group.formats[copy.edition] = (group.formats[copy.edition] ?? 0) + 1;
    };

    const pushCopyItem = (copy: any, listingType: 'SELL' | 'RENT') => {
      const item = {
        key: `${listingType}-${copy.id}`,
        type: 'copy',
        listingType,
        mediaId: copy.media.id,
        copyIds: [copy.id],
        title: copy.media.title,
        poster: copy.media.poster,
        category: copy.media.category,
        listingNote: copy.listingNote,
        releaseYear: copy.media.releaseYear,
        edition: copy.edition,
        condition: copy.condition,
        media: buildMediaShape(copy.media),
        price: listingType === 'SELL' ? copy.sellPrice : copy.deposit,
        deposit: listingType === 'RENT' ? copy.deposit : null,
        availableCopies: 1,
        formats: {
          DVD: copy.edition === 'DVD' ? 1 : 0,
          BLURAY: copy.edition === 'BLURAY' ? 1 : 0,
          UHD_4K: copy.edition === 'UHD_4K' ? 1 : 0,
        },
      };

      if (listingType === 'SELL') {
        saleItems.push(item);
      } else {
        rentItems.push(item);
      }
    };

    for (const copy of copies) {
      const hasBoxSetListing = Boolean(copy.boxSet && (copy.boxSet.canSell || copy.boxSet.canRent));

      if (hasBoxSetListing) {
        if (copy.boxSet?.canSell) {
          pushBoxGroup(copy, 'SELL');
        }
        if (copy.boxSet?.canRent) {
          pushBoxGroup(copy, 'RENT');
        }
        continue;
      }

      if (copy.canSell) {
        pushCopyItem(copy, 'SELL');
      }
      if (copy.canRent) {
        pushCopyItem(copy, 'RENT');
      }
    }

    const boxItems = [...boxGroups.values()].sort((a, b) => a.title.localeCompare(b.title));
    for (const item of boxItems) {
      if (item.listingType === 'SELL') {
        saleItems.push(item);
      } else {
        rentItems.push(item);
      }
    }

    return {
      seller,
      saleItems,
      rentItems,
      items: [...saleItems, ...rentItems],
    };
  }

  private async addCopyCounts(mediaItems: { id: number }[]) {
    if (mediaItems.length === 0) {
      return [];
    }

    const mediaIds = mediaItems.map((media) => media.id);

    const countsByMedia = new Map<
      number,
      {
        dvd: number;
        bluray: number;
        fourk: number;
        softcover: number;
        hardcover: number;
        cd: number;
        vinyl: number;
        availableCopies: number;
        hasSell: boolean;
        hasRent: boolean;
      }
    >();

    for (const id of mediaIds) {
      countsByMedia.set(id, {
        dvd: 0,
        bluray: 0,
        fourk: 0,
        softcover: 0,
        hardcover: 0,
        cd: 0,
        vinyl: 0,
        availableCopies: 0,
        hasSell: false,
        hasRent: false,
      });
    }

    const copiesWithAvailability = await this.prisma.copy.findMany({
      where: {
        mediaId: {
          in: mediaIds,
        },
        archivedAt: null,
        tradeItems: {
          none: {
            trade: {
              status: {
                in: RESERVED_TRADE_STATUSES,
              },
            },
          },
        },
      },
      select: {
        mediaId: true,
        edition: true,
        canSell: true,
        canRent: true,
        boxSet: {
          select: {
            canSell: true,
            canRent: true,
          },
        },
      },
    });

    for (const copy of copiesWithAvailability) {
      const counts = countsByMedia.get(copy.mediaId);
      if (!counts) continue;

      const canSell =
        copy.canSell || copy.boxSet?.canSell;

      const canRent =
        copy.canRent || copy.boxSet?.canRent;
      const editionValue = String(copy.edition);

      /*
      * Available for marketplace
      *
      * A copy is available for sale if it can currently
      * be sold and isn't tied up in a reserved trade.
      */
      if (canSell) {
        counts.availableCopies++;
        counts.hasSell = true;

        switch (editionValue) {
          case 'DVD':
            counts.dvd++;
            break;

          case 'BLURAY':
            counts.bluray++;
            break;

          case 'UHD_4K':
            counts.fourk++;
            break;

          case 'SOFT_COVER':
            counts.softcover++;
            break;

          case 'HARD_COVER':
            counts.hardcover++;
            break;

          case 'CD':
            counts.cd++;
            break;

          case 'VINYL':
            counts.vinyl++;
            break;
        }
      }

      /*
      * Rental availability is kept separate.
      */
      if (canRent) {
        counts.hasRent = true;
      }
    }

    return mediaItems.map((item) => ({
      ...item,
      ...countsByMedia.get(item.id),
    }));
  }
}
