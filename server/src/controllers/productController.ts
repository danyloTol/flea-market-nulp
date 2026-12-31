import { bindPhotos, InvalidUpload } from '../services/media';
import { Request, Response } from 'express';
import { Prisma, ProductStatus } from '@prisma/client';
import prisma from '../prisma';
import { AuthRequest } from '../middleware/authMiddleware';

function isPhotoUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /\s/.test(value)) return false;
  return URL.canParse(value);
}

export const getProducts = async (req: Request, res: Response): Promise<void> => {
  return listProducts(req, res, {
    status: ProductStatus.ACTIVE,
    hiddenReason: null,
    user: { bannedAt: null },
  });
};

async function listProducts(req: Request, res: Response, where: Prisma.ProductWhereInput): Promise<void> {
  try {
    const {
      search,
      categoryId,
      location,
      minPrice,
      maxPrice,
      sortBy = 'createdAt',
      order = 'desc',
      page = '1',
      limit = '12',
    } = req.query;

    const invalidNumber = [minPrice, maxPrice].some(value => value !== undefined &&
      (typeof value !== 'string' || !value.trim() || !Number.isFinite(Number(value)) || Number(value) < 0));
    if (invalidNumber || Number(minPrice) > Number(maxPrice) ||
        [page, limit].some(value => typeof value !== 'string' || !/^[1-9]\d{0,6}$/.test(value)) ||
        [search, categoryId, location].some(value => value !== undefined &&
          (typeof value !== 'string' || value.length > 256))) {
      res.status(400).json({ message: 'Перевірте параметри каталогу.' });
      return;
    }

    const condition = req.query.condition;
    if (condition === 'NEW' || condition === 'USED') where.condition = condition;
    else if (condition !== undefined) {
      res.status(400).json({ message: 'Некоректний стан товару.' });
      return;
    }
    if (typeof search === 'string' && search.trim() !== '') {
      where.OR = [
        { title: { contains: search.trim(), mode: 'insensitive' } },
        { description: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    if (typeof categoryId === 'string' && categoryId.trim() !== '') {
      where.categoryId = categoryId.trim();
    }

    if (typeof location === 'string' && location.trim() !== '') {
      where.location = location.trim();
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined && !isNaN(Number(minPrice))) {
        where.price.gte = Number(minPrice);
      }
      if (maxPrice !== undefined && !isNaN(Number(maxPrice))) {
        where.price.lte = Number(maxPrice);
      }
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const take = Math.min(50, Math.max(1, Number(limit) || 12));
    const skip = (pageNum - 1) * take;

    const validSortFields = ['createdAt', 'price'];
    const sortField = validSortFields.includes(String(sortBy)) ? String(sortBy) : 'createdAt';
    const sortOrder: Prisma.SortOrder = String(order).toLowerCase() === 'asc' ? 'asc' : 'desc';

    const [products, totalCount] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: [{ [sortField]: sortOrder }, { id: 'desc' }],
        include: {
          category: {
            select: { id: true, name: true, slug: true },
          },
          user: {
            select: { id: true, name: true, institute: true },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    res.status(200).json({
      data: products,
      pagination: {
        total: totalCount,
        page: pageNum,
        limit: take,
        totalPages: Math.ceil(totalCount / take),
      },
    });
  } catch (error) {
    console.error('Помилка при отриманні списку товарів:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при отриманні товарів' });
  }
}

export const getMyProducts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.userId) {
      res.status(401).json({ message: 'Неавторизовано' });
      return;
    }

    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? Math.min(50, requestedLimit) : 12;
    const where: Prisma.ProductWhereInput = {
      userId: req.userId,
      status: { in: [ProductStatus.ACTIVE, ProductStatus.SOLD] },
    };
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { category: { select: { id: true, name: true, slug: true } } },
      }),
      prisma.product.count({ where }),
    ]);
    res.status(200).json({
      data: products,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Помилка отримання власних оголошень:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при отриманні власних оголошень' });
  }
};

export const getProductById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string') {
      res.status(400).json({ message: 'Некоректний ідентифікатор товару' });
      return;
    }

    const product = await prisma.product.findFirst({
      where: {
        id,
        hiddenReason: null,
        user: { bannedAt: null },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            telegram: true,
            showEmail: true,
            showTelegram: true,
            institute: true,
            createdAt: true,
          },
        },
        category: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    if (!product) {
      res.status(404).json({ message: `Товар не знайдено` });
      return;
    }

    const { showEmail, showTelegram, email, telegram, ...seller } = product.user;
    res.set('Cache-Control', 'no-store');
    res.status(200).json({
      ...product,
      user: { ...seller, email: showEmail ? email : null, telegram: showTelegram ? telegram : null },
    });
  } catch (error) {
    console.error('Помилка при отриманні товару:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера' });
  }
};

const listingRelations = {
  category: true,
  user: { select: { id: true, name: true, institute: true } },
};

type ListingFields = {
  condition?: 'NEW' | 'USED' | null;
  title: string;
  description: string;
  location: string;
  categoryId: string;
  price: number;
  images: string[];
};

function listingFields(body: unknown, res: Response, partial: false): Promise<ListingFields | undefined>;
function listingFields(body: unknown, res: Response, partial: true, previousLocation: string): Promise<Partial<ListingFields> | undefined>;
async function listingFields(body: unknown, res: Response, partial: boolean, previousLocation?: string) {
  const invalid = (message: string) => {
    res.status(400).json({ message });
    return undefined;
  };
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('Некоректні дані оголошення');
  const fields = Object.keys(body);
  const allowed = ['title', 'description', 'location', 'categoryId', 'price', 'images', 'condition'];
  if (partial && (!fields.length || fields.some(key => !allowed.includes(key)))) {
    return invalid('Передайте лише доступні для редагування поля оголошення');
  }
  const { title, description, location, categoryId, price = 0, images = [] } = body as Record<string, unknown>;
  const data: Partial<ListingFields> = {};
  if (fields.includes('condition')) {
    const { condition } = body as Record<string, unknown>;
    if (condition !== null && condition !== 'NEW' && condition !== 'USED') return invalid('Невідомий стан товару');
    data.condition = condition;
  }
  if (!partial || fields.includes('title')) {
    if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 80) {
      return invalid('Назва має містити від 4 до 80 символів');
    }
    data.title = title.trim();
  }
  if (!partial || fields.includes('description')) {
    if (typeof description !== 'string' || description.trim().length < 15) {
      return invalid('Опис має містити щонайменше 15 символів');
    }
    data.description = description.trim();
  }
  if (!partial || fields.includes('location')) {
    if (typeof location !== 'string' || !location.trim()) return invalid('Вкажіть локацію');
    if (location.trim() !== previousLocation && !await prisma.location.findUnique({ where: { name: location.trim() } })) {
      return invalid('Оберіть місце з довідника');
    }
    data.location = location.trim();
  }
  if (!partial || fields.includes('price')) {
    const value = typeof price === 'string' && price.trim() ? Number(price) : price;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000) {
      return invalid('Ціна має бути числом від 0 до 1 000 000 грн');
    }
    data.price = value;
  }
  if (!partial || fields.includes('images')) {
    if (!Array.isArray(images) || images.length > 3 || !images.every(isPhotoUrl)) {
      return invalid('Передайте масив із максимум трьох HTTP або HTTPS посилань на фото');
    }
    data.images = images;
  }
  if (!partial || fields.includes('categoryId')) {
    if (typeof categoryId !== 'string' || !categoryId.trim()) return invalid('Вкажіть категорію');
    const category = await prisma.category.findUnique({ where: { id: categoryId.trim() } });
    if (!category) return invalid('Вказана категорія не існує');
    data.categoryId = category.id;
  }
  return data;
}

export const editProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  const { userId } = req;
  const { id } = req.params;
  if (!userId) {
    res.status(401).json({ message: 'Неавторизовано' });
    return;
  }
  if (typeof id !== 'string' || !id.trim()) {
    res.status(400).json({ message: 'Некоректний ідентифікатор товару' });
    return;
  }
  try {
    const existing = await prisma.product.findUnique({ where: { id, hiddenReason: null }, select: { userId: true, images: true, location: true } });
    if (!existing) {
      res.status(404).json({ message: 'Товар не знайдено' });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ message: 'Ви можете редагувати лише власні оголошення' });
      return;
    }
    const data = await listingFields(req.body, res, true, existing.location);
    if (!data) return;
    const product = await prisma.$transaction(async tx => {
      const updated = await tx.product.update({
        where: { id, userId, hiddenReason: null, ...(data.images ? { images: { equals: existing.images } } : {}) },
        data, include: listingRelations,
      });
      if (data.images) await bindPhotos(tx, userId, id, existing.images, data.images);
      return updated;
    });
    res.json({ message: 'Оголошення оновлено', product });
  } catch (error) {
    if (error instanceof InvalidUpload) {
      res.status(400).json({ message: 'Фото недоступне. Видаліть його з форми та завантажте знову.' });
      return;
    }
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2025') {
      res.status(404).json({ message: 'Товар не знайдено' });
      return;
    }
    console.error('Failed to edit listing:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Не вдалося оновити оголошення' });
  }
};

export const createProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ message: 'Неавторизовано' });
      return;
    }

    const data = await listingFields(req.body, res, false);
    if (!data) return;
    const newProduct = await prisma.$transaction(async tx => {
      const created = await tx.product.create({
        data: { ...data, status: ProductStatus.ACTIVE, userId },
        include: listingRelations,
      });
      await bindPhotos(tx, userId, created.id, [], data.images);
      return created;
    });

    res.status(201).json({
      message: 'Оголошення успішно створено',
      product: newProduct,
    });
  } catch (error) {
    if (error instanceof InvalidUpload) {
      res.status(400).json({ message: 'Фото недоступне. Видаліть його з форми та завантажте знову.' });
      return;
    }
    console.error('Помилка створення товару:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при створенні оголошення' });
  }
};

export const updateProductStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (typeof id !== 'string') {
      res.status(400).json({ message: 'Некоректний ідентифікатор товару' });
      return;
    }
    const { status } = req.body ?? {};

    if (!userId) {
      res.status(401).json({ message: 'Неавторизовано' });
      return;
    }

    if (!status || !Object.values(ProductStatus).includes(status)) {
      res.status(400).json({
        message: `Некоректний статус. Дозволені: ${Object.values(ProductStatus).join(', ')}`,
      });
      return;
    }

    const product = await prisma.product.findUnique({
      where: { id, hiddenReason: null },
    });

    if (!product) {
      res.status(404).json({ message: 'Товар не знайдено' });
      return;
    }

    if (product.userId !== userId) {
      res.status(403).json({ message: 'Ви можете змінювати статус тільки своїх оголошень' });
      return;
    }

    const updatedProduct = await prisma.product.update({
      where: { id, hiddenReason: null },
      data: { status },
    });

    res.status(200).json({
      message: 'Статус оголошення успішно оновлено',
      product: updatedProduct,
    });
  } catch (error) {
    console.error('Помилка оновлення статусу:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера' });
  }
};

export const deleteProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (typeof id !== 'string') {
      res.status(400).json({ message: 'Некоректний ідентифікатор товару' });
      return;
    }

    if (!userId) {
      res.status(401).json({ message: 'Неавторизовано' });
      return;
    }

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      res.status(404).json({ message: 'Товар не знайдено' });
      return;
    }

    if (product.userId !== userId) {
      res.status(403).json({ message: 'Ви можете видаляти тільки свої оголошення' });
      return;
    }

    await prisma.product.delete({
      where: { id },
    });

    res.status(200).json({ message: 'Оголошення успішно видалено' });
  } catch (error) {
    console.error('Помилка видалення товару:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при видаленні оголошення' });
  }
};
