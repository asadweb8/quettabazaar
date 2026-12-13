import { IUser, ICustomerProfile, IMerchantAccount, IRiderAccount, IAdminAccount } from './user.js';

export interface IApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any[];
  };
}

export interface IPaginatedResponse<T = any> extends IApiResponse<T[]> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ILoginRequest {
  email: string;
  password: string;
}

export interface IRegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  defaultZone?: string;
}

export interface IAuthResponse {
  accessToken: string;
  user: IUser & {
    profile?: ICustomerProfile | IMerchantAccount | IRiderAccount | IAdminAccount | null;
  };
}
