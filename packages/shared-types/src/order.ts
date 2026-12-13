import {
  OrderStatus,
  FulfilmentStatus,
  AssignmentStatus,
  PaymentMethod,
  PaymentStatus,
  CommissionStatus,
  DeliveryFeeStatus,
  DiscountType,
  TicketType,
  TicketStatus
} from './enums.js';
import { IProduct, IMerchantShop } from './product.js';
import { ICustomerProfile, IRiderAccount } from './user.js';

export interface IShoppingCart {
  id: string;
  customerId: string;
  productId: string;
  quantity: number;
  addedAt: string | Date;
  product?: IProduct;
}

export interface IOrderItem {
  id: string;
  orderId: string;
  fulfilmentOrderId: string;
  productId: string;
  productName: string;
  unitPricePkr: number;
  quantity: number;
  lineSubtotalPkr: number;
  product?: IProduct;
}

export interface IMerchantFulfilmentOrder {
  id: string;
  fulfilmentNumber: string;
  orderId: string;
  shopId: string;
  merchantSubtotalPkr: number;
  deliveryFeePkr: number;
  status: FulfilmentStatus;
  createdAt: string | Date;
  updatedAt: string | Date;
  shop?: IMerchantShop;
  orderItems?: IOrderItem[];
  riderAssignment?: IRiderAssignment;
}

export interface IRiderAssignment {
  id: string;
  fulfilmentOrderId: string;
  riderId: string;
  assignedAt: string | Date;
  pickedUpAt?: string | Date | null;
  status: AssignmentStatus;
  rider?: IRiderAccount;
  deliveryRecord?: IDeliveryRecord;
}

export interface IDeliveryRecord {
  id: string;
  assignmentId: string;
  pickupZone: string;
  deliveryZone: string;
  distanceKm?: number | null;
  deliveredAt?: string | Date | null;
  deliveryProofUrl?: string | null;
  customerRating?: number | null;
  notes?: string | null;
}

export interface IPayment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amountPkr: number;
  status: PaymentStatus;
  transactionRef?: string | null;
  settledAt?: string | Date | null;
  createdAt: string | Date;
}

export interface IMerchantCommission {
  id: string;
  fulfilmentOrderId: string;
  merchantId: string;
  orderSubtotalPkr: number;
  commissionRate: number;
  commissionAmountPkr: number;
  merchantPayoutPkr: number;
  status: CommissionStatus;
  settledAt?: string | Date | null;
}

export interface IDeliveryFee {
  id: string;
  assignmentId: string;
  riderId: string;
  baseFeePkr: number;
  surgePkr: number;
  totalFeePkr: number;
  riderPayoutPkr: number;
  platformCutPkr: number;
  status: DeliveryFeeStatus;
}

export interface IPlatformRevenue {
  id: string;
  orderId: string;
  serviceFeePkr: number;
  totalCommissionPkr: number;
  deliveryPlatformCutPkr: number;
  totalRevenuePkr: number;
  createdAt: string | Date;
}

export interface ICoupon {
  id: string;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderPkr: number;
  maxDiscountPkr?: number | null;
  validFrom: string | Date;
  validUntil: string | Date;
  maxUses?: number | null;
  usageCount: number;
  isActive: boolean;
  createdAt: string | Date;
}

export interface ICouponUsage {
  id: string;
  couponId: string;
  orderId: string;
  customerId: string;
  discountAppliedPkr: number;
  usedAt: string | Date;
}

export interface ICustomerOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  deliveryAddressId: string;
  deliveryZone: string;
  deliveryAddressText: string;
  orderNotes?: string | null;
  paymentMethod: PaymentMethod;
  productSubtotalPkr: number;
  totalDeliveryFeePkr: number;
  serviceFeePkr: number;
  discountPkr: number;
  grandTotalPkr: number;
  status: OrderStatus;
  couponId?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  customer?: ICustomerProfile;
  fulfilmentOrders?: IMerchantFulfilmentOrder[];
  orderItems?: IOrderItem[];
  payment?: IPayment;
}

export interface IReview {
  id: string;
  customerId: string;
  productId?: string | null;
  shopId?: string | null;
  orderId: string;
  rating: number;
  comment?: string | null;
  createdAt: string | Date;
  customer?: ICustomerProfile;
}

export interface INotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  isRead: boolean;
  createdAt: string | Date;
}

export interface ISupportTicket {
  id: string;
  userId: string;
  orderId?: string | null;
  type: TicketType;
  subject: string;
  message: string;
  status: TicketStatus;
  adminResolution?: string | null;
  resolvedById?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}
