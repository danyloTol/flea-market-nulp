import { Request, Response } from 'express';
import cloudinary from '../config/cloudinary';

export const uploadImage = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ message: 'Файл зображення не надано' });
      return;
    }

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        asset_folder: process.env.CLOUDINARY_FOLDER?.trim() || 'flea-market-portfolio',
        transformation: [
          { width: 1200, height: 1200, crop: 'limit' },
          { quality: 'auto' },
        ],
      },
      (error, result) => {
        if (error || !result) {
          console.error('Помилка Cloudinary:', error);
          res.status(500).json({ message: 'Помилка завантаження фотографії в хмару' });
          return;
        }

        res.status(200).json({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    uploadStream.end(req.file.buffer);
  } catch (error) {
    console.error('Помилка обробника uploadImage:', error);
    res.status(500).json({ message: 'Внутрішня помилка сервера при завантаженні файлу' });
  }
};
