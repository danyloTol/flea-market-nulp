import { Request, Response } from 'express';
import cloudinary from '../config/cloudinary';

export const uploadImage = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ message: 'Файл зображення не надано' });
      return;
    }

    // Перевірка формату файлу (тільки зображення)
    const { buffer, mimetype } = req.file;
    const jpeg = mimetype === 'image/jpeg' && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    const png = mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    const webp = mimetype === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP';
    if (!(jpeg || png || webp)) {
      res.status(415).json({
        message: 'Підтримуються фото у форматах JPEG, PNG та WebP.',
      });
      return;
    }

    // Завантаження файлу через потік прямо в Cloudinary
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        asset_folder: process.env.CLOUDINARY_FOLDER?.trim() || 'flea-market-portfolio',
        transformation: [
          { width: 1200, height: 1200, crop: 'limit' }, // оптимізація розміру
          { quality: 'auto' }, // автокомпресія якості
        ],
      },
      (error, result) => {
        if (error || !result) {
          console.error('Помилка Cloudinary:', error);
          res.status(500).json({ message: 'Помилка завантаження фотографії в хмару' });
          return;
        }

        // Повертаємо готове посилання на картинку
        res.status(200).json({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    // Відправляємо буфер файлу в потік
    uploadStream.end(req.file.buffer);
  } catch (error) {
    console.error('Помилка обробника uploadImage:', error);
    res.status(500).json({ message: 'Внутрішня помилка сервера при завантаженні файлу' });
  }
};
