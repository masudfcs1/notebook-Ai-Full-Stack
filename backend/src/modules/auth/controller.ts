import { NextFunction, Request, Response } from 'express';
import { authService } from './service';
import {
  ChangePasswordInput,
  DeleteAccountInput,
  EmailInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateProfileInput,
  VerifyEmailInput,
  VerifyOTPInput,
} from './validation';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import {
  clearAccessTokenCookie,
  clearRefreshTokenCookie,
  getRefreshTokenFromCookie,
  setAccessTokenCookie,
  setRefreshTokenCookie,
} from '@/utils/cookie';
import { removeUploadByUrl } from '@/utils/file';
import { getDeviceInfo } from '@/utils/device';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { env } from '@/config';
import { HTTP_STATUS, MESSAGES } from '@/constants';

export class AuthController {
  private setSessionCookies(res: Response, accessToken: string, refreshToken: string): void {
    if (env.AUTH_TOKEN_TRANSPORT !== 'body') {
      setAccessTokenCookie(res, accessToken);
      setRefreshTokenCookie(res, refreshToken);
    }
  }

  private sessionBody(accessToken: string, refreshToken: string): Record<string, string> {
    return env.AUTH_TOKEN_TRANSPORT === 'cookie' ? {} : { accessToken, refreshToken };
  }

  register = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { name, username, email, password, phone } = req.body as unknown as RegisterInput;
    const result = await authService.register({ name, username, email, password, phone });
    return sendSuccess(
      res,
      result.message,
      {
        user: result.user,
        ...(result.developmentToken && { developmentToken: result.developmentToken }),
      },
      undefined,
      HTTP_STATUS.CREATED
    );
  });

  login = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { email, password, rememberMe } = req.body as unknown as LoginInput;
    const result = await authService.login({ email, password, rememberMe }, getDeviceInfo(req));
    this.setSessionCookies(res, result.accessToken, result.refreshToken);
    return sendSuccess(res, MESSAGES.LOGIN_SUCCESS, {
      user: result.user,
      ...this.sessionBody(result.accessToken, result.refreshToken),
    });
  });

  demoLogin = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const result = await authService.demoLogin(getDeviceInfo(req));
    this.setSessionCookies(res, result.accessToken, result.refreshToken);
    return sendSuccess(res, MESSAGES.LOGIN_SUCCESS, {
      user: result.user,
      ...this.sessionBody(result.accessToken, result.refreshToken),
    });
  });

  logout = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const body = req.body as unknown as RefreshTokenInput;
    await authService.logout(
      getAuthenticatedUserId(req),
      getRefreshTokenFromCookie(req) ?? body.refreshToken
    );
    clearAccessTokenCookie(res);
    clearRefreshTokenCookie(res);
    return sendSuccess(res, MESSAGES.LOGOUT_SUCCESS);
  });

  refreshToken = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const body = req.body as unknown as RefreshTokenInput;
    const token = getRefreshTokenFromCookie(req) ?? body.refreshToken;
    if (!token) {
      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        success: false,
        message: MESSAGES.TOKEN_INVALID,
      });
    }

    const result = await authService.refreshToken(token);
    this.setSessionCookies(res, result.accessToken, result.refreshToken);
    return sendSuccess(
      res,
      MESSAGES.REFRESH_TOKEN_SUCCESS,
      this.sessionBody(result.accessToken, result.refreshToken)
    );
  });

  changePassword = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const body = req.body as unknown as ChangePasswordInput;
    await authService.changePassword(getAuthenticatedUserId(req), body);
    clearAccessTokenCookie(res);
    clearRefreshTokenCookie(res);
    return sendSuccess(res, MESSAGES.PASSWORD_CHANGED);
  });

  forgotPassword = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { email } = req.body as unknown as EmailInput;
    const result = await authService.forgotPassword(email);
    return sendSuccess(
      res,
      result.message,
      result.developmentToken ? { developmentToken: result.developmentToken } : undefined
    );
  });

  resetPassword = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { token, password } = req.body as unknown as ResetPasswordInput;
    return sendSuccess(res, (await authService.resetPassword(token, password)).message);
  });

  verifyEmail = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { token } = req.body as unknown as VerifyEmailInput;
    return sendSuccess(res, (await authService.verifyEmail(token)).message);
  });

  resendVerification = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { email } = req.body as unknown as EmailInput;
    const result = await authService.resendVerification(email);
    return sendSuccess(
      res,
      result.message,
      result.developmentToken ? { developmentToken: result.developmentToken } : undefined
    );
  });

  sendOTP = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { email } = req.body as unknown as EmailInput;
    const result = await authService.sendOTP(email);
    return sendSuccess(
      res,
      result.message,
      result.developmentToken ? { developmentToken: result.developmentToken } : undefined
    );
  });

  verifyOTP = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { email, otp } = req.body as unknown as VerifyOTPInput;
    return sendSuccess(res, (await authService.verifyOTP(email, otp)).message);
  });

  getProfile = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    return sendSuccess(
      res,
      'Profile retrieved successfully',
      await authService.getProfile(getAuthenticatedUserId(req))
    );
  });

  updateProfile = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { name, username, phone } = req.body as unknown as UpdateProfileInput;
    const user = await authService.updateProfile(getAuthenticatedUserId(req), {
      name,
      username,
      phone,
    });
    return sendSuccess(res, MESSAGES.PROFILE_UPDATED, user);
  });

  updateProfileImage = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.file) {
      return res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'No file uploaded',
      });
    }

    const avatarUrl = `/uploads/image/${req.file.filename}`;
    const result = await authService.updateProfileImage(getAuthenticatedUserId(req), avatarUrl);
    await removeUploadByUrl(result.previousAvatar);
    return sendSuccess(res, MESSAGES.PROFILE_IMAGE_UPLOADED, result.user);
  });

  deleteProfileImage = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    await removeUploadByUrl(await authService.deleteProfileImage(getAuthenticatedUserId(req)));
    return sendSuccess(res, MESSAGES.PROFILE_IMAGE_DELETED);
  });

  deleteAccount = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { password } = req.body as unknown as DeleteAccountInput;
    await removeUploadByUrl(await authService.deleteAccount(getAuthenticatedUserId(req), password));
    clearAccessTokenCookie(res);
    clearRefreshTokenCookie(res);
    return sendSuccess(res, MESSAGES.ACCOUNT_DELETED);
  });

  getLoginHistory = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { page, limit } = req.query as unknown as { page: number; limit: number };
    const result = await authService.getLoginHistory(getAuthenticatedUserId(req), {
      take: limit,
      skip: (page - 1) * limit,
    });
    return sendSuccess(res, 'Login history retrieved', result.data);
  });
}

export const authController = new AuthController();
