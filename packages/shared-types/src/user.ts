import { UserRole, MerchantStatus, RiderVerification } from './enums.js';

export interface IUser {
  id: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface ICustomerProfile {
  id: string;
  userId: string;
  fullName: string;
  defaultZone?: string | null;
  walletBalancePkr: number;
  createdAt: string | Date;
}

export interface ICustomerAddress {
  id: string;
  customerId: string;
  label: string;
  recipientName: string;
  phone: string;
  zone: string;
  streetAddress: string;
  isDefault: boolean;
  createdAt: string | Date;
}

export interface IMerchantAccount {
  id: string;
  userId: string;
  ownerName: string;
  cnicMasked?: string | null;
  status: MerchantStatus;
  verified: boolean;
  commissionRate: number;
  joinedDate: string | Date;
}

export interface IRiderAccount {
  id: string;
  userId: string;
  fullName: string;
  cnicMasked?: string | null;
  zone: string;
  vehicleType: string;
  plateNumber: string;
  verificationStatus: RiderVerification;
  isOnline: boolean;
  rating: number;
  completedTrips: number;
  totalEarningsPkr: number;
}

export interface IAdminAccount {
  id: string;
  userId: string;
  fullName: string;
  department?: string | null;
  isSuperAdmin: boolean;
}
