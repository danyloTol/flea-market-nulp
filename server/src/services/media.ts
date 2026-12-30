import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '../prisma';
import cloudinary from '../config/cloudinary';

const scope = () => ({
  cloud: process.env.CLOUDINARY_CLOUD_NAME?.trim() || '',
  folder: process.env.CLOUDINARY_FOLDER?.trim() || 'flea-market-portfolio',
});

export class InvalidUpload extends Error {}

export async function uploadMedia(ownerId: string, buffer: Buffer, avatar: boolean) {
  const { cloud, folder } = scope();
  if (!cloud) throw new Error('Missing Cloudinary configuration');
  const publicId = 'fmn_' + randomUUID();
  // Reserve the ID first so a lost upload response can still be cleaned up.
  await prisma.mediaAsset.create({ data: {
    publicId, ownerId, avatar, cloud, folder, dueAt: new Date(Date.now() + 86400000),
  } });
  const url = await new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      asset_folder: avatar ? folder + '/avatars' : folder,
      public_id: publicId, overwrite: false,
      transformation: avatar
        ? [{ width: 512, height: 512, crop: 'fill', gravity: 'auto' }]
        : [{ width: 1200, height: 1200, crop: 'limit' }, { quality: 'auto' }],
    }, (error, result) => {
      if (error || !result?.secure_url || result.public_id !== publicId) {
        reject(error ?? new Error('Unexpected upload response'));
      } else resolve(result.secure_url);
    });
    stream.on('error', reject);
    stream.end(buffer);
  });
  await prisma.mediaAsset.update({ where: { publicId, consumed: false }, data: { url } });
  return { url, publicId };
}

export async function bindPhotos(tx: Prisma.TransactionClient, ownerId: string, productId: string,
  previous: string[], images: string[]) {
  const added = [...new Set(images.filter(url => !previous.includes(url)))];
  if (added.length) {
    const { count } = await tx.mediaAsset.updateMany({
      where: { ...scope(), ownerId, avatar: false, url: { in: added }, consumed: false, dueAt: { gt: new Date() } },
      data: { productId, consumed: true, dueAt: new Date(0) },
    });
    if (count !== added.length) throw new InvalidUpload();
  }
  if (previous.length) {
    await tx.mediaAsset.updateMany({
      where: { productId, ownerId, ...(images.length ? { url: { notIn: images } } : {}) },
      data: { productId: null },
    });
  }
}

const detached = { productId: null, avatarOfId: null };

export async function cleanupMedia() {
  const target = scope();
  if (!target.cloud) return;
  const jobs = await prisma.mediaAsset.findMany({
    where: { ...target, ...detached, dueAt: { lte: new Date() } },
    orderBy: { dueAt: 'asc' }, take: 20,
  });
  for (const { publicId, dueAt } of jobs) {
    // Claim atomically. A crash or failed deletion becomes retryable after the lease.
    const lease = new Date(Date.now() + 600000);
    const { count } = await prisma.mediaAsset.updateMany({
      where: { ...target, ...detached, publicId, dueAt },
      data: { consumed: true, dueAt: lease },
    });
    if (!count) continue;
    try {
      const { result } = await cloudinary.uploader.destroy(publicId, { invalidate: true });
      if (result !== 'ok' && result !== 'not found') throw new Error();
      await prisma.mediaAsset.deleteMany({ where: { publicId, ...detached, dueAt: lease } });
    } catch {
      console.warn('Media cleanup will retry', publicId);
    }
  }
}

let running = false;
let pending = false;

export async function requestCleanup() {
  if (running) { pending = true; return; }
  running = true;
  try {
    do {
      pending = false;
      await cleanupMedia();
    } while (pending);
  } catch {
    console.warn('Could not process media cleanup queue');
  } finally {
    running = false;
  }
}
