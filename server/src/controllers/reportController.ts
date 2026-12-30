import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import prisma from '../prisma';

export const reasons = ['SPAM', 'FRAUD', 'PROHIBITED', 'MISLEADING', 'OTHER'];

function failure(res: Response, error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (code === 'P2002') return res.status(409).json({ message: 'Вашу скаргу вже передано на розгляд' });
  if (code === 'P2034' || code === 'P2025' || code === 'P2003') {
    return res.status(409).json({ message: 'Дані змінилися. Оновіть сторінку й повторіть спробу' });
  }
  return res.status(500).json({ message: 'Не вдалося обробити скаргу' });
}

export async function reportProduct(req: AuthRequest, res: Response) {
  const reporterId = req.userId!;
  const { productId, reason, details = '' } = req.body ?? {};
  if (typeof productId !== 'string' || !productId.trim() || !reasons.includes(reason) ||
      typeof details !== 'string' || details.length > 500 || (reason === 'OTHER' && !details.trim())) {
    return res.status(400).json({ message: 'Оберіть причину та перевірте опис скарги' });
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const product = await tx.product.findFirst({
        where: { id: productId, hiddenReason: null, status: 'ACTIVE', user: { bannedAt: null } },
        select: { userId: true },
      });
      if (!product) return 404;
      if (product.userId === reporterId) return 403;
      await tx.report.create({ data: { productId, reporterId, reason, details: details.trim() || null } });
      return 201;
    }, { isolationLevel: 'Serializable' });
    return res.status(result).json({ message: result === 201 ? 'Скаргу надіслано' :
      result === 403 ? 'Не можна скаржитися на власне оголошення' : 'Оголошення недоступне' });
  } catch (error) { return failure(res, error); }
}

export async function listReports(req: AuthRequest, res: Response) {
  const { view = 'pending' } = req.query;
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      (view !== 'pending' && view !== 'hidden' && view !== 'history')) {
    return res.status(400).json({ message: 'Перевірте параметри списку' });
  }
  try {
    const paging = { skip: (page - 1) * 15, take: 16 };
    const data = view === 'history'
      ? await prisma.moderationAction.findMany({ ...paging, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })
      : await prisma.report.findMany({
        ...paging, where: { status: view === 'pending' ? 'PENDING' : 'HIDDEN' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: { product: { select: { id: true, title: true, description: true, images: true, hiddenReason: true } } },
      });
    return res.json({ data: data.slice(0, 15), hasMore: data.length > 15 });
  } catch (error) { return failure(res, error); }
}

export async function resolveReport(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const { action, reason = '' } = req.body ?? {};
  const moderatorId = req.userId!;
  if (typeof id !== 'string' || !['HIDE', 'DISMISS', 'RESTORE'].includes(action) ||
      typeof reason !== 'string' || reason.length > 500 || (action === 'HIDE' && !reason.trim())) {
    return res.status(400).json({ message: 'Перевірте дію та причину приховування' });
  }
  try {
    const status = await prisma.$transaction(async tx => {
      const report = await tx.report.findUnique({ where: { id }, include: { product: { select: { userId: true } } } });
      if (!report) return 404;
      if (report.product.userId === moderatorId || report.reporterId === moderatorId) return 403;
      const restoring = action === 'RESTORE';
      if (report.status !== (restoring ? 'HIDDEN' : 'PENDING')) return 409;
      const productId = report.productId;
      if (action !== 'DISMISS') {
        await tx.product.update({
          where: { id: productId, hiddenReason: restoring ? { not: null } : null },
          data: { hiddenReason: restoring ? null : reason.trim() },
        });
      }
      await tx.report.update({
        where: { id, status: report.status },
        data: { status: restoring ? 'RESTORED' : action === 'HIDE' ? 'HIDDEN' : 'DISMISSED' },
      });
      if (action === 'HIDE') {
        await tx.report.updateMany({ where: { productId, status: 'PENDING' }, data: { status: 'DISMISSED' } });
      }
      await tx.moderationAction.create({ data: {
        moderatorId, targetId: productId, reportId: id, action, reason: reason.trim() || null,
      } });
      return 204;
    }, { isolationLevel: 'Serializable' });
    if (status === 204) return res.status(204).end();
    return res.status(status).json({ message: status === 403 ? 'Потрібен інший модератор' :
      status === 409 ? 'Цю скаргу вже розглянули' : 'Скаргу не знайдено' });
  } catch (error) { return failure(res, error); }
}
