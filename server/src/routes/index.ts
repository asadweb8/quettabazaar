import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import categoryRoutes from '../modules/categories/categories.routes.js';
import zoneRoutes from '../modules/zones/zones.routes.js';
import shopRoutes from '../modules/shops/shops.routes.js';
import productRoutes from '../modules/products/products.routes.js';
import cartRoutes from '../modules/cart/cart.routes.js';
import orderRoutes from '../modules/orders/orders.routes.js';
import customerRoutes from '../modules/customers/customers.routes.js';
import adminRoutes from '../modules/admin/admin.routes.js';
import merchantPortalRoutes from '../modules/merchants/merchant.portal.routes.js';
import merchantApplicationRoutes from '../modules/merchants/merchant.application.routes.js';
import riderPortalRoutes from '../modules/riders/rider.portal.routes.js';
import riderOnboardingRoutes from '../modules/riders/rider.onboarding.routes.js';
import reviewRoutes from '../modules/reviews/reviews.routes.js';
import otpRoutes from '../modules/otp/otp.routes.js';
import { authenticate } from '../middleware/auth.js';
import { AuthController } from '../modules/auth/auth.controller.js';
import { rejectAdminPrivilegeEscalation } from '../modules/auth/auth.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/categories', categoryRoutes);
router.use('/zones', zoneRoutes);
router.use('/shops', shopRoutes);
router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/customers', customerRoutes);
router.use('/admin', adminRoutes);
router.use('/merchant-portal', merchantPortalRoutes);
router.use('/merchants/application', merchantApplicationRoutes);
router.use('/rider-portal', riderPortalRoutes);
router.use('/rider-onboarding', riderOnboardingRoutes);
router.use('/reviews', reviewRoutes);
router.use('/otp', otpRoutes);

// Role Upgrade Application Endpoints (Authenticated)
router.post('/merchants/apply', authenticate, rejectAdminPrivilegeEscalation, AuthController.applyMerchant);
router.post('/riders/apply', authenticate, rejectAdminPrivilegeEscalation, AuthController.applyRider);

export default router;
