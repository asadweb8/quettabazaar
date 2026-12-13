import { Request, Response, NextFunction } from 'express';
import { AuthService } from './auth.service.js';

function setRefreshCookie(res: Response, token: string) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export class AuthController {
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.login({
        ...req.body,
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.get('user-agent')
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async adminLogin(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.adminLogin({
        ...req.body,
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.get('user-agent')
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async registerCustomer(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.registerCustomer(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async registerMerchant(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.registerMerchant(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async registerRider(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.registerRider(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.sessionToken || req.headers.authorization?.replace('Bearer ', '');
      await AuthService.logout(token, req.user?.userId, req.ip || req.socket.remoteAddress);
      res.clearCookie('refreshToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/api/v1/auth'
      });
      res.json({ success: true, message: 'Logged out successfully. Active session revoked.' });
    } catch (err) {
      next(err);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, phone, identifier } = req.body;
      const target = identifier || email || phone;
      const result = await AuthService.forgotPassword(target || '');
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  static async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, newPassword } = req.body;
      const result = await AuthService.resetPassword(token, newPassword);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  static async verifyAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.params.token as string;
      const result = await AuthService.verifyAccount(token);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  static async verifyAdminMfa(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.verifyAdminMfa({
        ...req.body,
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.get('user-agent')
      });
      setRefreshCookie(res, result.refreshToken);
      const { refreshToken, ...safeResult } = result;
      res.json({ success: true, data: safeResult });
    } catch (err) {
      next(err);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.body.refreshToken || req.cookies?.refreshToken;
      const result = await AuthService.refreshToken(refreshToken);
      setRefreshCookie(res, result.refreshToken);
      const { refreshToken: rotatedRefreshToken, ...safeResult } = result;
      res.json({ success: true, data: safeResult });
    } catch (err) {
      next(err);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.getProfile(req.user!.userId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async applyMerchant(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.applyMerchant(req.user!.userId, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  static async applyRider(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.applyRider(req.user!.userId, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
}
