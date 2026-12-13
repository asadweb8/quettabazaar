import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Password must contain at least one letter and one number'),
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional(),
  defaultZone: z.string().optional(),
  role: z.enum(['CUSTOMER', 'MERCHANT', 'RIDER']).optional().default('CUSTOMER')
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required')
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token required')
});

export const merchantApplicationDetailsSchema = z.object({
  ownerName: z.string().trim().min(2, 'Owner full name must be at least 2 characters'),
  fatherName: z.string().trim().min(2, 'Father name must be at least 2 characters'),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must use YYYY-MM-DD format')
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
    }, 'Date of birth must be a valid calendar date'),
  cnicNumber: z.string().trim().min(1, 'CNIC number cannot be empty'),
  residentialAddress: z.string().trim().min(10, 'Residential address must be at least 10 characters'),
  shopName: z.string().trim().min(2, 'Shop name must be at least 2 characters'),
  category: z.string().trim().min(2, 'Business category is required'),
  zone: z.string().trim().min(2, 'Business zone is required'),
  address: z.string().trim().min(10, 'Complete business address must be at least 10 characters'),
  description: z.string().trim().min(10, 'Business description must be at least 10 characters'),
  shopPhone: z.string().trim().min(7, 'Shop contact number must be at least 7 characters'),
  openingHours: z.string().trim().min(3, 'Business opening hours are required')
});

export const merchantApplicationPatchSchema = merchantApplicationDetailsSchema.partial();

export const registerMerchantSchema = merchantApplicationDetailsSchema.extend({
  email: z.string().email('Valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Password must contain at least one letter and one number'),
  phone: z.string().min(7, 'Phone number is required and must be at least 7 digits'),
  category: z.string().trim().min(2, 'Business category is required'),
  zone: z.string().trim().min(2, 'Business zone is required')
});

export const registerRiderSchema = z.object({
  email: z.string().email('Valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Password must contain at least one letter and one number'),
  phone: z.string().min(7, 'Phone number is required and must be at least 7 digits'),
  fullName: z.string().min(2, 'Rider full name must be at least 2 characters'),
  zone: z.string().min(2, 'Delivery zone is required').optional(),
  preferredZone: z.string().optional(),
  vehicleType: z.string().optional(),
  plateNumber: z.string().optional(),
  cnicMasked: z.string().optional(),
  cnic: z.string().optional()
}).transform((data) => ({
  ...data,
  zone: data.zone || data.preferredZone || 'Jinnah Road',
  vehicleType: data.vehicleType || 'Motorcycle',
  cnicMasked: data.cnicMasked || data.cnic || null
}));

