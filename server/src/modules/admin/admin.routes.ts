import { Router, Request, Response, NextFunction } from 'express';
import type { RiderStatus, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize, requireAdminAccess } from '../../middleware/rbac.js';
import { parsePagination, buildPaginationMeta } from '../../utils/pagination.js';
import { AppError } from '../../middleware/errorHandler.js';
import { assertMerchantApplicationVerificationComplete } from '../merchants/merchantApplicationEligibility.js';
import {
  resolvePrivateDocument,
  decryptSensitiveText
} from '../../utils/secureStorage.js';
import {
  evaluateRiderActivation,
  recordAdminAudit
} from '../../services/riderVerificationService.js';
import { hasCompleteRiderVerification } from '../../services/riderEligibility.js';
import merchantApplicationsRoutes from './merchantApplications.routes.js';

const router = Router();

// All routes require explicitly authorized ADMIN or SUPER_ADMIN with AdminAccount and active MFA
router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'), requireAdminAccess());
router.use('/merchants', merchantApplicationsRoutes);

// GET /api/v1/admin/dashboard - aggregated metrics matching Admin UI
router.get('/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      totalOrders,
      totalCustomers,
      totalMerchants,
      totalRiders,
      recentOrders,
      ordersByStatus,
      revenueSummary
    ] = await Promise.all([
      prisma.customerOrder.count(),
      prisma.customerProfile.count(),
      prisma.merchantAccount.count(),
      prisma.riderAccount.count(),
      prisma.customerOrder.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { fullName: true } }
        }
      }),
      prisma.customerOrder.groupBy({
        by: ['status'],
        _count: { status: true }
      }),
      prisma.platformRevenue.aggregate({
        _sum: { totalRevenuePkr: true, serviceFeePkr: true, totalCommissionPkr: true }
      })
    ]);

    res.json({
      success: true,
      data: {
        totalOrders,
        totalCustomers,
        totalMerchants,
        totalRiders,
        recentOrders,
        ordersByStatus,
        revenueSummary: revenueSummary._sum
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/orders - full order registry
router.get('/orders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, search } = req.query;
    const { skip, take, page, limit } = parsePagination(req.query as any);

    const where: any = {};
    if (status && status !== 'ALL') where.status = status;
    if (search) {
      where.OR = [
        { orderNumber: { contains: String(search) } },
        { customer: { fullName: { contains: String(search) } } }
      ];
    }

    const [orders, total] = await Promise.all([
      prisma.customerOrder.findMany({
        where,
        skip,
        take,
        include: {
          customer: { select: { fullName: true, defaultZone: true } },
          fulfilmentOrders: {
            include: {
              shop: { select: { shopName: true } },
              riderAssignment: { include: { rider: { select: { fullName: true } } } }
            }
          },
          payment: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.customerOrder.count({ where })
    ]);

    res.json({
      success: true,
      data: orders,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/fulfilments/:id/status - update fulfilment order status (progress workflow)
router.put('/fulfilments/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const { status } = req.body;
    const allowed = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
    if (!allowed.includes(String(status))) {
      throw new AppError('Invalid fulfilment status.', 400, 'INVALID_FULFILMENT_STATUS');
    }
    const fulfilment = await prisma.merchantFulfilmentOrder.update({
      where: { id },
      data: { status }
    });
    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'ADMIN_FULFILMENT_STATUS_UPDATED',
      targetType: 'FULFILMENT_ORDER',
      targetId: id,
      details: JSON.stringify({ status }),
      ipAddress: req.ip
    });
    res.json({ success: true, data: fulfilment });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/fulfilments/:id/assign-rider - assign rider
router.put('/fulfilments/:id/assign-rider', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const { riderId } = req.body;
    const assignment = await prisma.riderAssignment.upsert({
      where: { fulfilmentOrderId: id },
      update: {
        riderId,
        status: 'ASSIGNED'
      },
      create: {
        fulfilmentOrderId: id,
        riderId,
        status: 'ASSIGNED'
      }
    });

    await prisma.merchantFulfilmentOrder.update({
      where: { id },
      data: { status: 'READY_FOR_PICKUP' }
    });

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'ADMIN_RIDER_MANUALLY_ASSIGNED',
      targetType: 'FULFILMENT_ORDER',
      targetId: id,
      details: JSON.stringify({ riderId }),
      ipAddress: req.ip
    });

    res.json({ success: true, data: assignment });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/riders - list riders
router.get('/riders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const includeDeleted = req.query.includeDeleted === 'true';
    const allowedStatuses = ['DRAFT', 'PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'];
    if (status && status !== 'ALL' && !allowedStatuses.includes(status)) {
      throw new AppError('Invalid rider status filter.', 400, 'INVALID_RIDER_STATUS');
    }
    const where: any = {
      ...(status && status !== 'ALL' ? { status: status as RiderStatus } : {}),
      ...(includeDeleted ? {} : { user: { isDeleted: false } })
    };
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { applicationRef: { contains: search } },
        { riderCode: { contains: search } },
        { plateNumber: { contains: search } },
        { user: { is: { email: { contains: search } } } },
        { user: { is: { phone: { contains: search } } } }
      ];
    }
    const [riders, total, statusGroups] = await Promise.all([
      prisma.riderAccount.findMany({
        where,
        skip,
        take,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              isActive: true,
              isSuspended: true,
              isDeleted: true,
              suspensionReason: true,
              createdAt: true
            }
          }
        },
        // RiderAccount has no createdAt column; order by its related User timestamp.
        orderBy: { user: { createdAt: 'desc' } }
      }),
      prisma.riderAccount.count({ where }),
      prisma.riderAccount.groupBy({
        by: ['status'],
        where: includeDeleted ? {} : { user: { isDeleted: false } },
        _count: { _all: true }
      })
    ]);
    const counts = Object.fromEntries(allowedStatuses.map((value) => [value, 0])) as Record<string, number>;
    for (const group of statusGroups) counts[group.status] = group._count._all;
    res.json({ success: true, data: riders, counts, meta: buildPaginationMeta(total, page, limit) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/riders/:id/status - approve, reject, or suspend rider
router.put('/riders/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const { status, reason } = req.body;
    const allowedStatuses = ['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'REJECTED', 'SUSPENDED'];

    if (status === 'APPROVED') {
      throw new AppError(
        'Rider activation is only allowed through the strict verification workflow.',
        409,
        'RIDER_STRICT_VERIFICATION_REQUIRED'
      );
    }
    if (!allowedStatuses.includes(status)) {
      throw new AppError('Invalid rider status.', 400, 'INVALID_RIDER_STATUS');
    }
    if (status === 'REJECTED' && (typeof reason !== 'string' || !reason.trim())) {
      throw new AppError('A rejection reason is required.', 400, 'RIDER_REJECTION_REASON_REQUIRED');
    }

    const existingRider = await prisma.riderAccount.findUnique({
      where: { id }
    });

    if (!existingRider) {
      throw new AppError('Rider application not found.', 404, 'NOT_FOUND');
    }

    // Applicant cannot approve their own application
    if (existingRider.userId === req.user?.userId) {
      throw new AppError('Administrative conflict: You cannot approve or modify your own rider application.', 403, 'SELF_APPROVAL_FORBIDDEN');
    }

    const rider = await prisma.$transaction(async (tx) => {
      const updated = await tx.riderAccount.update({
        where: { id },
        data: {
          status: status as any,
          verificationStatus: status === 'REJECTED' ? 'REJECTED' : 'PENDING',
          isOnline: false,
          ...(status === 'REJECTED' ? { adminNotes: reason.trim() } : {})
        }
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: status === 'REJECTED'
            ? 'RIDER_APPLICATION_REJECTED'
            : status === 'SUSPENDED'
              ? 'RIDER_APPLICATION_SUSPENDED'
              : 'RIDER_APPLICATION_STATUS_UPDATED',
          targetType: 'RIDER_APPLICATION',
          targetId: id,
          details: JSON.stringify({
            from: existingRider.status,
            to: status,
            reason: status === 'REJECTED' ? reason.trim() : undefined
          }),
          ipAddress: req.ip
        }
      });
      return updated;
    });
    res.json({ success: true, data: rider });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/customers - list customers
router.get('/customers', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const [customers, total] = await Promise.all([
      prisma.customerProfile.findMany({
        skip,
        take,
        include: {
          user: { select: { id: true, email: true, phone: true, isActive: true, isSuspended: true } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.customerProfile.count()
    ]);
    res.json({ success: true, data: customers, meta: buildPaginationMeta(total, page, limit) });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/users - list users with multi-roles & suspension status
router.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { search } = req.query;
    const { skip, take, page, limit } = parsePagination(req.query as any);

    const where: any = {};
    if (search) {
      where.OR = [
        { email: { contains: String(search) } },
        { phone: { contains: String(search) } }
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          isSuspended: true,
          suspensionReason: true,
          emailVerified: true,
          createdAt: true,
          roles: { select: { role: true, assignedAt: true } },
          customerProfile: { select: { fullName: true } },
          merchantAccount: { select: { ownerName: true, status: true } },
          riderAccount: { select: { fullName: true, status: true } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.user.count({ where })
    ]);

    res.json({
      success: true,
      data: users,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/users/:id/suspend - toggle suspension on any user
router.put('/users/:id/suspend', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const { isSuspended, suspensionReason } = req.body;

    if (id === req.user!.userId) {
      throw new AppError('Administrators cannot suspend or reactivate their own account.', 403, 'SELF_SUSPENSION_FORBIDDEN');
    }

    const target = await prisma.user.findUnique({
      where: { id },
      include: { roles: true }
    });
    if (!target || target.isDeleted) {
      throw new AppError('Target user not found.', 404, 'NOT_FOUND');
    }

    const targetRoles = Array.from(new Set([target.role, ...target.roles.map((r) => r.role)]));
    const targetIsAdmin = targetRoles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    const actorIsSuperAdmin = req.user!.roles.includes('SUPER_ADMIN');

    if (targetIsAdmin && !actorIsSuperAdmin) {
      await recordAdminAudit({
        adminUserId: req.user!.userId,
        action: 'PRIVILEGE_ESCALATION_ATTEMPT',
        targetType: 'USER',
        targetId: id,
        details: JSON.stringify({ attemptedAction: 'SUSPEND_ADMIN', targetRoles }),
        ipAddress: req.ip
      });
      throw new AppError('Only a Super Administrator can suspend or reactivate an administrator account.', 403, 'FORBIDDEN');
    }

    if (Boolean(isSuspended) && targetRoles.includes('SUPER_ADMIN')) {
      const activeSuperAdminCount = await prisma.user.count({
        where: {
          isActive: true,
          isDeleted: false,
          isSuspended: false,
          OR: [
            { role: 'SUPER_ADMIN' },
            { roles: { some: { role: 'SUPER_ADMIN' } } }
          ]
        }
      });
      if (activeSuperAdminCount <= 1) {
        throw new AppError('The last active Super Administrator cannot be suspended.', 409, 'LAST_SUPER_ADMIN');
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        isSuspended: Boolean(isSuspended),
        suspensionReason: isSuspended ? (suspensionReason || 'Suspended by Administrator') : null
      }
    });

    // If suspended, revoke all active sessions immediately
    if (isSuspended) {
      await prisma.session.deleteMany({
        where: { userId: id }
      });
    }

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: isSuspended ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      targetType: 'USER',
      targetId: id,
      details: suspensionReason || undefined,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `User account ${isSuspended ? 'suspended' : 'reactivated'}.`,
      data: {
        id: user.id,
        isSuspended: user.isSuspended,
        suspensionReason: user.suspensionReason
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/users/:id/roles - assign additional role (supports multi-role users)
router.post('/users/:id/roles', authorize('SUPER_ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const role = req.body.role as UserRole;
    const validRoles: UserRole[] = ['CUSTOMER', 'MERCHANT', 'RIDER', 'ADMIN', 'SUPER_ADMIN'];
    if (!validRoles.includes(role)) {
      throw new AppError('Role name is required.', 400, 'MISSING_ROLE');
    }
    if (id === req.user!.userId) {
      throw new AppError('Administrators cannot change their own roles.', 403, 'SELF_ROLE_CHANGE');
    }

    const target = await prisma.user.findUnique({
      where: { id },
      include: { customerProfile: true, merchantAccount: true, riderAccount: true, adminAccount: true }
    });
    if (!target || !target.isActive || target.isDeleted || target.isSuspended) {
      throw new AppError('Target user is not eligible for role assignment.', 404, 'NOT_FOUND');
    }

    const assignment = await prisma.$transaction(async (tx) => {
      const upserted = await tx.userRoleAssignment.upsert({
        where: {
          userId_role: {
            userId: id,
            role
          }
        },
        update: {},
        create: {
          userId: id,
          role
        }
      });

      if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
        const displayName =
          target.adminAccount?.fullName ||
          target.customerProfile?.fullName ||
          target.merchantAccount?.ownerName ||
          target.riderAccount?.fullName ||
          target.email.split('@')[0];

        await tx.adminAccount.upsert({
          where: { userId: id },
          update: {
            ...(role === 'SUPER_ADMIN' ? { isSuperAdmin: true } : {})
          },
          create: {
            userId: id,
            fullName: displayName,
            department: 'Platform Administration',
            isSuperAdmin: role === 'SUPER_ADMIN'
          }
        });

        // Force fresh admin MFA authentication when elevated to privileged role
        await tx.session.deleteMany({ where: { userId: id } });
      }

      return upserted;
    });

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'USER_ROLE_GRANTED',
      targetType: 'USER',
      targetId: id,
      details: JSON.stringify({ role }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Role ${role} granted to user.`,
      data: assignment
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/admin/users/:id/roles/:role - revoke a role from user
router.delete('/users/:id/roles/:role', authorize('SUPER_ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const role = req.params.role as UserRole;
    const validRoles: UserRole[] = ['CUSTOMER', 'MERCHANT', 'RIDER', 'ADMIN', 'SUPER_ADMIN'];
    if (!validRoles.includes(role)) {
      throw new AppError('Invalid role.', 400, 'INVALID_ROLE');
    }
    if (id === req.user!.userId) {
      throw new AppError('Administrators cannot change their own roles.', 403, 'SELF_ROLE_CHANGE');
    }

    const target = await prisma.user.findUnique({
      where: { id },
      include: { roles: true, adminAccount: true }
    });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    if (role === 'SUPER_ADMIN') {
      const superAdminCount = await prisma.user.count({
        where: {
          isActive: true,
          isDeleted: false,
          isSuspended: false,
          OR: [
            { role: 'SUPER_ADMIN' },
            { roles: { some: { role: 'SUPER_ADMIN' } } }
          ]
        }
      });
      if (superAdminCount <= 1) {
        throw new AppError('The last Super Administrator cannot be removed.', 409, 'LAST_SUPER_ADMIN');
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.userRoleAssignment.deleteMany({
        where: {
          userId: id,
          role
        }
      });

      const remainingAssignments = await tx.userRoleAssignment.findMany({
        where: { userId: id },
        select: { role: true }
      });

      // Ensure primary users.role column never retains the revoked privileged role
      if (target.role === role) {
        const fallbackRole: UserRole =
          remainingAssignments.find((r) => r.role !== role)?.role || 'CUSTOMER';
        await tx.user.update({
          where: { id },
          data: { role: fallbackRole }
        });
      }

      const finalRoles = new Set<UserRole>([
        target.role === role
          ? (remainingAssignments.find((r) => r.role !== role)?.role || 'CUSTOMER')
          : target.role,
        ...remainingAssignments.map((r) => r.role)
      ]);

      if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
        const stillHasAdmin = finalRoles.has('ADMIN') || finalRoles.has('SUPER_ADMIN');
        if (!stillHasAdmin && target.adminAccount) {
          await tx.adminAccount.delete({ where: { userId: id } });
        } else if (role === 'SUPER_ADMIN' && target.adminAccount) {
          await tx.adminAccount.update({
            where: { userId: id },
            data: { isSuperAdmin: finalRoles.has('SUPER_ADMIN') }
          });
        }
        // Immediately revoke active sessions when admin privileges are removed
        await tx.session.deleteMany({ where: { userId: id } });
      }
    });

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'USER_ROLE_REVOKED',
      targetType: 'USER',
      targetId: id,
      details: JSON.stringify({ role }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Role ${role} revoked from user.`
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PART 7 — ADMIN DELIVERY CONTROL & PRODUCT MODERATION
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/deliveries/overview - comprehensive delivery command view
router.get('/deliveries/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      unassignedDeliveries,
      availableOnlineRiders,
      pendingOffers,
      activeAssignments,
      completedDeliveries,
      declinedOffers,
      expiredOffers,
      recentAssignmentHistory
    ] = await Promise.all([
      // 1. Unassigned deliveries
      prisma.merchantFulfilmentOrder.findMany({
        where: {
          status: 'READY_FOR_PICKUP',
          riderAssignment: null
        },
        include: {
          shop: { select: { shopName: true, zone: true, address: true } },
          order: { select: { orderNumber: true, deliveryZone: true, deliveryAddressText: true } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      // 2. Available online riders
      prisma.riderAccount.findMany({
        where: {
          isOnline: true,
          status: 'APPROVED',
          user: { isActive: true, isSuspended: false, isDeleted: false }
        },
        include: {
          assignments: {
            where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'] } }
          }
        }
      }),
      // 3. Pending offers
      prisma.deliveryOffer.findMany({
        where: { status: 'PENDING' },
        include: {
          rider: { select: { fullName: true, zone: true } },
          fulfilmentOrder: { select: { fulfilmentNumber: true } }
        }
      }),
      // 4. Accepted / In-transit assignments
      prisma.riderAssignment.findMany({
        where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT'] } },
        include: {
          rider: { select: { fullName: true, zone: true, plateNumber: true } },
          fulfilmentOrder: {
            select: {
              fulfilmentNumber: true,
              shop: { select: { shopName: true, zone: true } },
              order: { select: { deliveryZone: true } }
            }
          },
          deliveryRecord: true
        },
        orderBy: { assignedAt: 'desc' }
      }),
      // 5. Completed deliveries
      prisma.riderAssignment.findMany({
        where: { status: 'DELIVERED' },
        take: 20,
        include: {
          rider: { select: { fullName: true } },
          fulfilmentOrder: { select: { fulfilmentNumber: true } },
          deliveryRecord: true
        },
        orderBy: { assignedAt: 'desc' }
      }),
      // 6. Declined offers
      prisma.deliveryOffer.findMany({
        where: { status: 'DECLINED' },
        take: 15,
        include: {
          rider: { select: { fullName: true } },
          fulfilmentOrder: { select: { fulfilmentNumber: true } }
        },
        orderBy: { offeredAt: 'desc' }
      }),
      // 7. Expired offers
      prisma.deliveryOffer.findMany({
        where: { status: 'EXPIRED' },
        take: 15,
        include: {
          rider: { select: { fullName: true } },
          fulfilmentOrder: { select: { fulfilmentNumber: true } }
        },
        orderBy: { offeredAt: 'desc' }
      }),
      // 8. Recent assignment / cancellation / timeout / reassignment audit history
      prisma.deliveryStatusHistory.findMany({
        take: 40,
        include: {
          fulfilmentOrder: {
            select: {
              fulfilmentNumber: true,
              shop: { select: { shopName: true, zone: true } },
              order: { select: { orderNumber: true, deliveryZone: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    res.json({
      success: true,
      data: {
        unassignedDeliveries,
        availableOnlineRiders: availableOnlineRiders.map((r) => ({
          ...r,
          activeRunsCount: r.assignments.length
        })),
        pendingOffers,
        activeAssignments,
        completedDeliveries,
        declinedOffers,
        expiredOffers,
        recentAssignmentHistory
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/deliveries/:id/manual-assign - manual assign/reassign
router.post('/deliveries/:id/manual-assign', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fulfilmentId = String(req.params.id);
    const { riderId } = req.body;
    const adminUser = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: { adminAccount: true }
    });
    const adminName = adminUser?.adminAccount?.fullName || adminUser?.email || 'Administrator';

    const { RiderAssignmentService } = await import('../../services/riderAssignmentService.js');
    const assignment = await RiderAssignmentService.adminManualAssign(fulfilmentId, riderId, adminName);

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'ADMIN_DELIVERY_MANUAL_ASSIGN',
      targetType: 'FULFILMENT_ORDER',
      targetId: fulfilmentId,
      details: JSON.stringify({ riderId, adminName }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Delivery run assigned to rider manually.',
      data: assignment
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/deliveries/:id/audit-history - status changes audit trail
router.get('/deliveries/:id/audit-history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fulfilmentId = String(req.params.id);
    const history = await prisma.deliveryStatusHistory.findMany({
      where: { fulfilmentOrderId: fulfilmentId },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/products - product moderation catalogue
router.get('/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const { search, approvalStatus } = req.query;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: String(search) } },
        { shop: { shopName: { contains: String(search) } } }
      ];
    }
    if (approvalStatus && approvalStatus !== 'ALL') {
      where.approvalStatus = approvalStatus;
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        include: {
          shop: { select: { shopName: true, zone: true } },
          category: { select: { name: true } },
          images: { take: 1 }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.product.count({ where })
    ]);

    res.json({
      success: true,
      data: products,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/products/:id/moderation - approve or reject product
router.put('/products/:id/moderation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productId = String(req.params.id);
    const { approvalStatus } = req.body;
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(String(approvalStatus))) {
      throw new AppError('Invalid product approval status.', 400, 'INVALID_APPROVAL_STATUS');
    }

    const product = await prisma.product.update({
      where: { id: productId },
      data: { approvalStatus }
    });

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'ADMIN_PRODUCT_MODERATED',
      targetType: 'PRODUCT',
      targetId: productId,
      details: JSON.stringify({ approvalStatus }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Product moderation status updated to ${approvalStatus}`,
      data: product
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// RIDER VERIFICATION MANAGEMENT, PRIVATE DOCUMENTS, PAYMENTS & AUDIT LOGS
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/riders/:id/details - full rider application, documents, payments & audit logs
router.get('/riders/:id/details', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const rider = await prisma.riderAccount.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, phone: true, isSuspended: true, createdAt: true } },
        feePayments: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!rider) {
      throw new AppError('Rider application not found.', 404, 'NOT_FOUND');
    }

    const auditLogs = await prisma.adminAuditLog.findMany({
      where: {
        OR: [
          { targetId: id },
          { targetId: { in: rider.feePayments.map((p) => p.id) } }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: 30
    });

    // Only authorized admins can view decrypted CNIC when needed (never logged)
    const decryptedCnic = rider.cnicEncrypted ? decryptSensitiveText(rider.cnicEncrypted) : null;

    res.json({
      success: true,
      data: {
        ...rider,
        cnicEncrypted: undefined, // never send ciphertext
        cnicFullRestricted: decryptedCnic,
        documentsAvailable: {
          profilePhoto: Boolean(rider.profilePhotoPath),
          cnicFront: Boolean(rider.cnicFrontPath),
          cnicBack: Boolean(rider.cnicBackPath),
          licenceFront: Boolean(rider.licenceFrontPath),
          licenceBack: Boolean(rider.licenceBackPath),
          registrationDoc: Boolean(rider.registrationDocPath)
        },
        auditLogs
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/riders/:id/document/:docKey - secure private document viewer
router.get('/riders/:id/document/:docKey', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const docKey = String(req.params.docKey);
    const rider = await prisma.riderAccount.findUnique({
      where: { id },
      include: { feePayments: true }
    });

    if (!rider) {
      throw new AppError('Rider application not found.', 404, 'NOT_FOUND');
    }

    let storageKey: string | null = null;
    if (docKey.startsWith('paymentReceipt:')) {
      const paymentId = docKey.split(':')[1];
      const payment = rider.feePayments.find((p) => p.id === paymentId);
      storageKey = payment?.receiptPath || null;
    } else {
      const map: Record<string, string | null> = {
        profilePhoto: rider.profilePhotoPath,
        cnicFront: rider.cnicFrontPath,
        cnicBack: rider.cnicBackPath,
        licenceFront: rider.licenceFrontPath,
        licenceBack: rider.licenceBackPath,
        registrationDoc: rider.registrationDocPath
      };
      storageKey = map[docKey] || null;
    }

    if (!storageKey) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }

    const { fullPath, mimeType } = resolvePrivateDocument(storageKey);

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'VIEW_SENSITIVE_DOCUMENT',
      targetType: 'RIDER_APPLICATION',
      targetId: id,
      details: `Viewed private document: ${docKey}`,
      ipAddress: req.ip
    });

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/riders/:id/verify - granular verification & strict activation
router.put('/riders/:id/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const {
      applicationStatus,
      identityStatus,
      licenceStatus,
      adminNotes,
      requestedDocumentsNote
    } = req.body;

    const existing = await prisma.riderAccount.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Rider application not found.', 404, 'NOT_FOUND');
    }

    if (existing.userId === req.user?.userId) {
      throw new AppError('Administrative conflict: Cannot verify your own rider application.', 403, 'SELF_APPROVAL_FORBIDDEN');
    }

    if (applicationStatus === 'REJECTED' && (typeof adminNotes !== 'string' || !adminNotes.trim())) {
      throw new AppError('A rejection reason is required.', 400, 'RIDER_REJECTION_REASON_REQUIRED');
    }

    const updateData: any = {};
    const auditActions: string[] = [];
    const statusChanges: Record<string, { from: string; to: string }> = {};

    if (identityStatus && ['PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED'].includes(identityStatus)) {
      updateData.identityStatus = identityStatus;
      auditActions.push(`identity=${identityStatus}`);
      statusChanges.identity = { from: existing.identityStatus, to: identityStatus };
    }
    if (licenceStatus && ['PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED'].includes(licenceStatus)) {
      updateData.licenceStatus = licenceStatus;
      auditActions.push(`licence=${licenceStatus}`);
      statusChanges.licence = { from: existing.licenceStatus, to: licenceStatus };
    }
    if (adminNotes !== undefined) {
      updateData.adminNotes = adminNotes;
    }
    if (requestedDocumentsNote !== undefined) {
      updateData.requestedDocumentsNote = requestedDocumentsNote;
    }

    if (applicationStatus && ['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(applicationStatus)) {
      updateData.status = applicationStatus;
      if (applicationStatus === 'REJECTED' || applicationStatus === 'SUSPENDED') {
        updateData.verificationStatus = 'REJECTED';
        updateData.isOnline = false;
      } else if (applicationStatus !== 'APPROVED') {
        updateData.verificationStatus = 'PENDING';
        updateData.isOnline = false;
      }
      auditActions.push(`application=${applicationStatus}`);
      statusChanges.application = { from: existing.status, to: applicationStatus };
    }

    await prisma.riderAccount.update({
      where: { id },
      data: updateData
    });

    // Strict Activation Check: only activates & issues ID card when ALL 4 approvals are complete
    const evaluated = await evaluateRiderActivation(id, req.user!.userId);

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: applicationStatus === 'DOCUMENTS_REQUIRED'
        ? 'RIDER_DOCS_REQUESTED'
        : applicationStatus === 'APPROVED'
        ? 'RIDER_APPLICATION_APPROVED'
        : applicationStatus === 'REJECTED'
        ? 'RIDER_APPLICATION_REJECTED'
        : 'RIDER_VERIFICATION_UPDATED',
      targetType: 'RIDER_APPLICATION',
      targetId: id,
      details: JSON.stringify({
        changes: statusChanges,
        notes: requestedDocumentsNote || adminNotes || undefined,
        updatedFields: auditActions
      }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message:
        evaluated?.verificationStatus === 'VERIFIED' && evaluated?.riderCode
          ? `Rider verified and activated! Official Rider ID ${evaluated.riderCode} issued.`
          : 'Rider verification status updated. Account will activate once application, identity, licence, and PKR 5,000 fee are all approved.',
      data: evaluated
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/rider-payments/:paymentId/verify - approve or reject PKR 5,000 fee payment
router.put('/rider-payments/:paymentId/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const paymentId = String(req.params.paymentId);
    const { decision, reviewNotes } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      throw new AppError('Decision must be APPROVED or REJECTED.', 400, 'INVALID_DECISION');
    }

    const payment = await prisma.riderFeePayment.findUnique({ where: { id: paymentId } });
    if (!payment) {
      throw new AppError('Payment record not found.', 404, 'NOT_FOUND');
    }

    if (payment.status === 'APPROVED') {
      throw new AppError('This payment has already been approved. Duplicate approvals are blocked.', 409, 'DUPLICATE_PAYMENT_APPROVAL');
    }

    const updatedPayment = await prisma.$transaction(async (tx) => {
      const p = await tx.riderFeePayment.update({
        where: { id: paymentId },
        data: {
          status: decision,
          reviewedByUserId: req.user!.userId,
          reviewedAt: new Date(),
          reviewNotes: reviewNotes || null
        }
      });

      await tx.riderAccount.update({
        where: { id: payment.riderId },
        data: { paymentStatus: decision }
      });

      return p;
    });

    const evaluatedRider = await evaluateRiderActivation(payment.riderId, req.user!.userId);

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: decision === 'APPROVED' ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED',
      targetType: 'RIDER_PAYMENT',
      targetId: paymentId,
      details: JSON.stringify({
        from: payment.status,
        to: decision,
        reason: reviewNotes || undefined,
        paymentMethod: payment.paymentMethod,
        amountPkr: payment.amountPkr
      }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Payment ${decision.toLowerCase()}.`,
      data: {
        payment: updatedPayment,
        rider: evaluatedRider
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/payment-configs - list official payment method settings
router.get('/payment-configs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const methods: Array<'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER'> = ['EASYPAISA', 'JAZZCASH', 'BANK_TRANSFER'];
    const configs = await prisma.paymentMethodConfig.findMany();
    const map = new Map(configs.map((c) => [c.method, c]));

    res.json({
      success: true,
      data: methods.map((m) => map.get(m) || {
        method: m,
        isEnabled: false,
        accountTitle: '',
        accountNumberOrIban: '',
        bankOrProviderName: '',
        instructions: '',
        qrCodeData: ''
      })
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/payment-configs/:method - configure receiving account for Easypaisa / JazzCash / Bank Transfer
router.put('/payment-configs/:method', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const method = String(req.params.method).toUpperCase();
    if (!['EASYPAISA', 'JAZZCASH', 'BANK_TRANSFER'].includes(method)) {
      throw new AppError('Invalid payment method.', 400, 'INVALID_METHOD');
    }

    const { isEnabled, accountTitle, accountNumberOrIban, bankOrProviderName, instructions, qrCodeData } = req.body;

    if (Boolean(isEnabled) && (!accountTitle?.trim() || !accountNumberOrIban?.trim())) {
      throw new AppError('Account Title and Account Number/IBAN are required before enabling a payment method.', 400, 'ACCOUNT_DETAILS_REQUIRED');
    }

    const updated = await prisma.paymentMethodConfig.upsert({
      where: { method: method as any },
      create: {
        method: method as any,
        isEnabled: Boolean(isEnabled),
        accountTitle: accountTitle?.trim() || null,
        accountNumberOrIban: accountNumberOrIban?.trim() || null,
        bankOrProviderName: bankOrProviderName?.trim() || null,
        instructions: instructions?.trim() || null,
        qrCodeData: qrCodeData?.trim() || null,
        updatedByUserId: req.user!.userId
      },
      update: {
        isEnabled: Boolean(isEnabled),
        accountTitle: accountTitle?.trim() || null,
        accountNumberOrIban: accountNumberOrIban?.trim() || null,
        bankOrProviderName: bankOrProviderName?.trim() || null,
        instructions: instructions?.trim() || null,
        qrCodeData: qrCodeData?.trim() || null,
        updatedByUserId: req.user!.userId
      }
    });

    await recordAdminAudit({
      adminUserId: req.user!.userId,
      action: 'PAYMENT_CONFIG_UPDATED',
      targetType: 'PAYMENT_CONFIG',
      targetId: updated.id,
      details: `Method=${method}, Enabled=${updated.isEnabled}`,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `${method} configuration saved.`,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/audit-logs - list recent admin audit logs with optional filtering
router.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { action, targetType } = req.query;
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const where: any = {};
    if (action && action !== 'ALL') where.action = { contains: String(action) };
    if (targetType && targetType !== 'ALL') where.targetType = String(targetType);

    const [logs, total] = await Promise.all([
      prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take
      }),
      prisma.adminAuditLog.count({ where })
    ]);
    res.json({ success: true, data: logs, meta: buildPaginationMeta(total, page, limit) });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// REVIEWS & RATINGS MODERATION
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/reviews - list, search, and filter all reviews
router.get('/reviews', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ReviewService } = await import('../reviews/reviews.service.js');
    const { rating, targetType, shopId, riderId, dateFrom, dateTo, search, isModerated, page, limit } = req.query;

    const result = await ReviewService.getAdminReviews({
      rating: rating ? Number(rating) : undefined,
      targetType: targetType === 'RIDER' || targetType === 'MERCHANT' ? targetType : undefined,
      shopId: shopId ? String(shopId) : undefined,
      riderId: riderId ? String(riderId) : undefined,
      dateFrom: dateFrom ? String(dateFrom) : undefined,
      dateTo: dateTo ? String(dateTo) : undefined,
      search: search ? String(search) : undefined,
      isModerated: isModerated !== undefined ? isModerated === 'true' : undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/admin/reviews/:id/moderate - moderate / flag / hide inappropriate review
router.put('/reviews/:id/moderate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ReviewService } = await import('../reviews/reviews.service.js');
    const reviewId = String(req.params.id);
    const { isModerated, reason } = req.body;

    const updated = await ReviewService.moderateReview(
      req.user!.userId,
      reviewId,
      Boolean(isModerated),
      reason
    );

    res.json({
      success: true,
      message: isModerated ? 'Review marked as inappropriate and hidden.' : 'Review restored.',
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN USER MANAGEMENT — BLOCK / UNBLOCK / SOFT-DELETE MERCHANTS & RIDERS
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/v1/admin/merchants/:id/block
router.post('/merchants/:id/block', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Blocked by administrator';
    const existing = await prisma.merchantAccount.findUnique({ where: { id }, include: { shop: true, user: true } });
    if (!existing) throw new AppError('Merchant account not found.', 404, 'NOT_FOUND');
    if (existing.userId === req.user?.userId) throw new AppError('Cannot block your own account.', 403, 'SELF_ACTION_FORBIDDEN');
    if (existing.user.isDeleted) throw new AppError('Cannot block a deleted account.', 400, 'ACCOUNT_DELETED');

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isSuspended: true, suspensionReason: reason }
      });
      await tx.session.deleteMany({ where: { userId: existing.userId } });
      const m = await tx.merchantAccount.update({
        where: { id },
        data: { status: 'SUSPENDED' },
        include: { shop: true, user: { select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true, suspensionReason: true, createdAt: true } } }
      });
      if (existing.shop) {
        await tx.merchantShop.update({ where: { id: existing.shop.id }, data: { isOpen: false } });
      }
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'BLOCK_MERCHANT',
          targetType: 'MERCHANT',
          targetId: id,
          details: JSON.stringify({ from: existing.status, to: 'SUSPENDED', reason, userId: existing.userId }),
          ipAddress: req.ip || null
        }
      });
      return m;
    });

    res.json({ success: true, message: 'Merchant blocked and active sessions invalidated.', data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/merchants/:id/unblock
router.post('/merchants/:id/unblock', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Unblocked by administrator';
    const existing = await prisma.merchantAccount.findUnique({
      where: { id },
      include: { shop: true, user: true, documents: { where: { isCurrent: true } } }
    });
    if (!existing) throw new AppError('Merchant account not found.', 404, 'NOT_FOUND');
    if (existing.user.isDeleted) throw new AppError('Cannot unblock a deleted account.', 400, 'ACCOUNT_DELETED');
    if (!existing.user.isActive) throw new AppError('Cannot restore an inactive account.', 409, 'MERCHANT_ACCOUNT_NOT_ELIGIBLE');
    if (!existing.user.isSuspended && existing.status !== 'SUSPENDED') {
      throw new AppError('Merchant account is not suspended.', 409, 'MERCHANT_NOT_SUSPENDED');
    }
    assertMerchantApplicationVerificationComplete(existing);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isSuspended: false, suspensionReason: null }
      });
      const m = await tx.merchantAccount.update({
        where: { id },
        data: {
          status: 'APPROVED',
          verified: true,
          reviewedAt: new Date(),
          reviewedByAdminId: req.user!.userId
        },
        include: { shop: true, user: { select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true, suspensionReason: true, createdAt: true } } }
      });
      if (existing.shop) {
        await tx.merchantShop.update({ where: { id: existing.shop.id }, data: { isOpen: true } });
      }
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'UNBLOCK_MERCHANT',
          targetType: 'MERCHANT',
          targetId: id,
          details: JSON.stringify({ from: existing.status, to: 'APPROVED', reason, userId: existing.userId }),
          ipAddress: req.ip || null
        }
      });
      return m;
    });

    res.json({ success: true, message: 'Merchant access restored.', data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/admin/merchants/:id (Soft delete — preserves orders, payments, reviews, audit logs)
router.delete('/merchants/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Soft-deleted by administrator';
    const existing = await prisma.merchantAccount.findUnique({ where: { id }, include: { shop: true, user: true } });
    if (!existing) throw new AppError('Merchant account not found.', 404, 'NOT_FOUND');
    if (existing.userId === req.user?.userId) throw new AppError('Cannot delete your own account.', 403, 'SELF_ACTION_FORBIDDEN');

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          isDeleted: true,
          isActive: false,
          isSuspended: true,
          deletedAt: new Date(),
          deletedReason: reason,
          deletedByAdminId: req.user!.userId
        }
      });
      await tx.session.deleteMany({ where: { userId: existing.userId } });
      await tx.merchantAccount.update({ where: { id }, data: { status: 'SUSPENDED' } });
      if (existing.shop) {
        await tx.merchantShop.update({ where: { id: existing.shop.id }, data: { isOpen: false } });
      }
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'SOFT_DELETE_MERCHANT',
          targetType: 'MERCHANT',
          targetId: id,
          details: JSON.stringify({ reason, userId: existing.userId, preservedHistory: true }),
          ipAddress: req.ip || null
        }
      });
    });

    res.json({ success: true, message: 'Merchant account soft-deleted. Historical records preserved.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/riders/:id/block
router.post('/riders/:id/block', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Blocked by administrator';
    const existing = await prisma.riderAccount.findUnique({ where: { id }, include: { user: true } });
    if (!existing) throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
    if (existing.userId === req.user?.userId) throw new AppError('Cannot block your own account.', 403, 'SELF_ACTION_FORBIDDEN');
    if (existing.user.isDeleted) throw new AppError('Cannot block a deleted account.', 400, 'ACCOUNT_DELETED');

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isSuspended: true, suspensionReason: reason }
      });
      await tx.session.deleteMany({ where: { userId: existing.userId } });
      await tx.deliveryOffer.updateMany({
        where: { riderId: id, status: 'PENDING' },
        data: { status: 'EXPIRED' }
      });
      const r = await tx.riderAccount.update({
        where: { id },
        data: { status: 'SUSPENDED', isOnline: false },
        include: { user: { select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true, suspensionReason: true, createdAt: true } } }
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'BLOCK_RIDER',
          targetType: 'RIDER',
          targetId: id,
          details: JSON.stringify({ from: existing.status, to: 'SUSPENDED', reason, userId: existing.userId }),
          ipAddress: req.ip || null
        }
      });
      return r;
    });

    res.json({ success: true, message: 'Rider blocked and active sessions invalidated.', data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/riders/:id/unblock
router.post('/riders/:id/unblock', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Unblocked by administrator';
    const existing = await prisma.riderAccount.findUnique({ where: { id }, include: { user: true } });
    if (!existing) throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
    if (existing.user.isDeleted) throw new AppError('Cannot unblock a deleted account.', 400, 'ACCOUNT_DELETED');
    if (!existing.user.isActive) throw new AppError('Cannot restore an inactive account.', 409, 'RIDER_ACCOUNT_NOT_ELIGIBLE');
    if (!existing.user.isSuspended && existing.status !== 'SUSPENDED') {
      throw new AppError('Rider account is not suspended.', 409, 'RIDER_NOT_SUSPENDED');
    }
    if (!hasCompleteRiderVerification({ ...existing, status: 'APPROVED' })) {
      throw new AppError(
        'Rider cannot be restored until identity, licence, and registration fee verification are approved.',
        409,
        'RIDER_VERIFICATION_INCOMPLETE'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isSuspended: false, suspensionReason: null }
      });
      const r = await tx.riderAccount.update({
        where: { id },
        data: { status: 'APPROVED', isOnline: false },
        include: { user: { select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true, suspensionReason: true, createdAt: true } } }
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'UNBLOCK_RIDER',
          targetType: 'RIDER',
          targetId: id,
          details: JSON.stringify({ from: existing.status, to: 'APPROVED', reason, userId: existing.userId }),
          ipAddress: req.ip || null
        }
      });
      return r;
    });

    res.json({ success: true, message: 'Rider access restored.', data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/admin/riders/:id (Soft delete — preserves deliveries, reviews, audit logs)
router.delete('/riders/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Soft-deleted by administrator';
    const existing = await prisma.riderAccount.findUnique({ where: { id }, include: { user: true } });
    if (!existing) throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
    if (existing.userId === req.user?.userId) throw new AppError('Cannot delete your own account.', 403, 'SELF_ACTION_FORBIDDEN');

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          isDeleted: true,
          isActive: false,
          isSuspended: true,
          deletedAt: new Date(),
          deletedReason: reason,
          deletedByAdminId: req.user!.userId
        }
      });
      await tx.session.deleteMany({ where: { userId: existing.userId } });
      await tx.deliveryOffer.updateMany({
        where: { riderId: id, status: 'PENDING' },
        data: { status: 'EXPIRED' }
      });
      await tx.riderAccount.update({ where: { id }, data: { status: 'SUSPENDED', isOnline: false } });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.user!.userId,
          action: 'SOFT_DELETE_RIDER',
          targetType: 'RIDER',
          targetId: id,
          details: JSON.stringify({ reason, userId: existing.userId, preservedHistory: true }),
          ipAddress: req.ip || null
        }
      });
    });

    res.json({ success: true, message: 'Rider account soft-deleted. Historical records preserved.' });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN INVENTORY MONITORING
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/inventory/overview
router.get('/inventory/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { computeStockStatus } = await import('../inventory/inventory.service.js');
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
    const merchantId = req.query.merchantId ? String(req.query.merchantId) : 'ALL';
    const stockStatusFilter = req.query.stockStatus ? String(req.query.stockStatus) : 'ALL';

    const allProducts = await prisma.product.findMany({
      include: {
        category: { select: { name: true } },
        shop: {
          select: {
            id: true,
            shopName: true,
            merchantId: true,
            merchant: {
              select: {
                id: true,
                ownerName: true,
                status: true,
                user: { select: { isDeleted: true } }
              }
            }
          }
        }
      },
      orderBy: { stockQty: 'asc' }
    });

    const activeProducts = allProducts.filter((p) => !p.isDeleted && !p.shop?.merchant?.user?.isDeleted);

    const enriched = activeProducts.map((p) => {
      const stockStatus = computeStockStatus(p.stockQty, p.lowStockThreshold);
      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        categoryName: p.category?.name || 'Uncategorized',
        pricePkr: Number(p.pricePkr),
        stockQty: p.stockQty,
        lowStockThreshold: p.lowStockThreshold,
        inStock: p.inStock,
        isActive: p.isActive,
        stockStatus,
        shopId: p.shop.id,
        shopName: p.shop.shopName,
        merchantId: p.shop.merchantId,
        merchantOwner: p.shop.merchant.ownerName,
        updatedAt: p.updatedAt
      };
    });

    // Global stats
    const totalProducts = enriched.length;
    const totalAvailableUnits = enriched.reduce((sum, p) => sum + p.stockQty, 0);
    const lowStockCount = enriched.filter((p) => p.stockStatus === 'LOW_STOCK').length;
    const outOfStockCount = enriched.filter((p) => p.stockStatus === 'OUT_OF_STOCK').length;

    // Merchant-wise summary
    const merchantMap = new Map<string, { merchantId: string; shopName: string; ownerName: string; totalProducts: number; totalUnits: number; lowStockCount: number; outOfStockCount: number }>();
    for (const p of enriched) {
      if (!merchantMap.has(p.merchantId)) {
        merchantMap.set(p.merchantId, {
          merchantId: p.merchantId,
          shopName: p.shopName,
          ownerName: p.merchantOwner,
          totalProducts: 0,
          totalUnits: 0,
          lowStockCount: 0,
          outOfStockCount: 0
        });
      }
      const m = merchantMap.get(p.merchantId)!;
      m.totalProducts += 1;
      m.totalUnits += p.stockQty;
      if (p.stockStatus === 'LOW_STOCK') m.lowStockCount += 1;
      if (p.stockStatus === 'OUT_OF_STOCK') m.outOfStockCount += 1;
    }

    const filteredProducts = enriched.filter((p) => {
      const matchMerchant = merchantId === 'ALL' || p.merchantId === merchantId;
      const matchStatus = stockStatusFilter === 'ALL' || p.stockStatus === stockStatusFilter;
      const matchSearch =
        !search ||
        p.name.toLowerCase().includes(search) ||
        (p.sku && p.sku.toLowerCase().includes(search)) ||
        p.shopName.toLowerCase().includes(search);
      return matchMerchant && matchStatus && matchSearch;
    });

    res.json({
      success: true,
      data: {
        summary: {
          totalProducts,
          totalAvailableUnits,
          lowStockCount,
          outOfStockCount
        },
        merchants: Array.from(merchantMap.values()),
        products: filteredProducts
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/inventory/:productId/history
router.get('/inventory/:productId/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productId = String(req.params.productId);
    const history = await prisma.stockMovement.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

export default router;
