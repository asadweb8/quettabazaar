import type { UserRole } from '@prisma/client';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

type MerchantPermissionAction = 'READ' | 'UPDATE';

export function requireMerchantApplicationPermission(action: MerchantPermissionAction) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError('Unauthorized. Login required.', 401, 'UNAUTHORIZED');
      }

      const roles = (req.user.roles || [req.user.role])
        .filter((role): role is UserRole => role === 'ADMIN' || role === 'SUPER_ADMIN');
      const permissions = await prisma.rolePermission.findMany({
        where: { role: { in: roles }, resource: 'MERCHANT_APPLICATIONS' },
        select: { action: true, scope: true }
      });
      const allowed = permissions.some((permission) =>
        permission.scope === 'ALL' &&
        (permission.action === action || permission.action === 'MANAGE')
      );

      if (!allowed) {
        throw new AppError('You do not have permission to access merchant applications.', 403, 'MERCHANT_APPLICATION_FORBIDDEN');
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
