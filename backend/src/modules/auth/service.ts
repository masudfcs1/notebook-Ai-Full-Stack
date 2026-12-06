import { OneTimeTokenType, Prisma, User } from '@prisma/client';
import { prisma } from '@/database';
import { authRepository } from './repository';
import { comparePassword, hashPassword } from '@/utils/password';
import {
  generateAccessToken,
  generateRefreshToken,
  getTokenExpiration,
  verifyRefreshToken,
} from '@/utils/jwt';
import {
  generateOTP,
  generateUUID,
  generateVerificationToken,
  hashToken,
  safeEqualTokenHashes,
} from '@/utils/generators';
import { addMinutes } from '@/utils/date';
import { env } from '@/config';
import { MESSAGES } from '@/constants';
import { AppError } from '@/helpers/error.helper';
import { IDeviceInfo, IJWTPayload } from '@/interfaces';
import { logger } from '@/logger';
import { authDeliveryService, AuthDeliveryResult } from '@/shared';
import { invalidateUserAuthCache } from '@/middlewares/auth.middleware';
import { toUserResponse } from './dto';

interface ChallengeResult extends AuthDeliveryResult {
  message: string;
}

const normalizeEmail = (email: string): string => email.trim().toLowerCase();
const normalizeUsername = (username?: string): string | undefined => username?.trim().toLowerCase();

export class AuthService {
  private assertCanAuthenticate(user: User): void {
    if (user.deletedAt || user.status === 'DELETED') {
      throw AppError.invalidCredentials();
    }
    if (user.status === 'SUSPENDED') {
      throw AppError.forbidden(MESSAGES.ACCOUNT_SUSPENDED);
    }
    if (user.status === 'INACTIVE') {
      throw AppError.forbidden(MESSAGES.ACCOUNT_INACTIVE);
    }
    if (user.status === 'PENDING' || !user.isVerified) {
      throw AppError.forbidden(MESSAGES.EMAIL_NOT_VERIFIED);
    }
  }

  private async createChallenge(
    userId: number,
    email: string,
    type: OneTimeTokenType,
    rawToken: string,
    ttlMinutes: number
  ): Promise<AuthDeliveryResult> {
    const expiresAt = addMinutes(new Date(), ttlMinutes);

    await authRepository.createOneTimeToken({
      tokenHash: hashToken(rawToken, env.AUTH_TOKEN_SECRET),
      type,
      userId,
      expiresAt,
    });

    return authDeliveryService.deliver({
      type,
      recipient: email,
      token: rawToken,
      expiresAt,
    });
  }

  async register(data: {
    name?: string;
    username?: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<{
    user: ReturnType<typeof toUserResponse>;
    message: string;
    developmentToken?: string;
  }> {
    const email = normalizeEmail(data.email);
    const username = normalizeUsername(data.username);
    const conflicts = await authRepository.checkConflict(email, username);

    if (conflicts.emailConflict) throw AppError.conflict(MESSAGES.EMAIL_ALREADY_EXISTS);
    if (conflicts.usernameConflict) {
      throw AppError.conflict(MESSAGES.USERNAME_ALREADY_EXISTS);
    }

    const hashedPassword = await hashPassword(data.password);

    try {
      const user = await authRepository.create({
        name: data.name,
        username: username ?? `user_${generateUUID().split('-')[0]}`,
        email,
        password: hashedPassword,
        phone: data.phone,
      });
      const delivery = await this.createChallenge(
        user.id,
        user.email,
        OneTimeTokenType.EMAIL_VERIFICATION,
        generateVerificationToken(),
        env.EMAIL_VERIFICATION_TTL_MINUTES
      );

      logger.info({ userId: user.id }, 'User registered');
      return { user: toUserResponse(user), message: MESSAGES.REGISTER_SUCCESS, ...delivery };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict('Email or username already exists');
      }
      throw error;
    }
  }

  async login(
    data: { email: string; password: string; rememberMe?: boolean },
    deviceInfo?: IDeviceInfo
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    user: ReturnType<typeof toUserResponse>;
  }> {
    const user = await authRepository.findByEmail(normalizeEmail(data.email));

    if (!user || !user.password) throw AppError.invalidCredentials();

    const isPasswordValid = await comparePassword(data.password, user.password);
    if (!isPasswordValid) {
      void authRepository
        .createLoginHistory({
          userId: user.id,
          ipAddress: deviceInfo?.ipAddress,
          userAgent: deviceInfo?.userAgent,
          device: deviceInfo?.device,
          browser: deviceInfo?.browser,
          os: deviceInfo?.os,
          successful: false,
          message: 'Invalid credentials',
        })
        .catch((error) => logger.error({ error }, 'Failed to record login history'));
      throw AppError.invalidCredentials();
    }

    this.assertCanAuthenticate(user);
    return this.issueSession(user, Boolean(data.rememberMe), deviceInfo);
  }

  private async issueSession(
    user: User,
    rememberMe: boolean,
    deviceInfo?: IDeviceInfo
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    user: ReturnType<typeof toUserResponse>;
  }> {
    const payload: IJWTPayload = {
      userId: user.id,
      uuid: user.uuid,
      email: user.email,
      role: user.role,
    };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload, rememberMe);
    const expiresAt = getTokenExpiration(refreshToken);
    if (!expiresAt) throw AppError.internal('Could not determine session expiry');

    const [, updatedUser] = await Promise.all([
      authRepository.createRefreshToken({
        token: hashToken(refreshToken, env.AUTH_TOKEN_SECRET),
        userId: user.id,
        expiresAt,
        userAgent: deviceInfo?.userAgent,
        ipAddress: deviceInfo?.ipAddress,
      }),
      authRepository.updateLastLogin(user.id),
      authRepository.createLoginHistory({
        userId: user.id,
        ipAddress: deviceInfo?.ipAddress,
        userAgent: deviceInfo?.userAgent,
        device: deviceInfo?.device,
        browser: deviceInfo?.browser,
        os: deviceInfo?.os,
        successful: true,
      }),
    ]);

    logger.info({ userId: user.id }, 'User logged in');
    return { accessToken, refreshToken, user: toUserResponse(updatedUser) };
  }

  async demoLogin(deviceInfo?: IDeviceInfo): Promise<{
    accessToken: string;
    refreshToken: string;
    user: ReturnType<typeof toUserResponse>;
  }> {
    const demoEmail = 'demo@inkfolio.app';
    let user = await prisma.user.findUnique({ where: { email: demoEmail } });

    if (!user || user.deletedAt || user.status === 'DELETED') {
      const hashedPassword = await hashPassword('Demo!Inkfolio2026');
      user = await prisma.user.upsert({
        where: { email: demoEmail },
        update: {
          name: 'Alex Demo',
          username: 'inkfolio_demo',
          password: hashedPassword,
          role: 'USER',
          status: 'ACTIVE',
          isVerified: true,
          deletedAt: null,
        },
        create: {
          name: 'Alex Demo',
          username: 'inkfolio_demo',
          email: demoEmail,
          password: hashedPassword,
          role: 'USER',
          status: 'ACTIVE',
          isVerified: true,
        },
      });
    } else if (!user.isVerified || user.status !== 'ACTIVE') {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true, status: 'ACTIVE' },
      });
    }

    await prisma.userPreferences.upsert({
      where: { userId: user.id },
      update: { onboardingCompleted: true },
      create: {
        userId: user.id,
        onboardingCompleted: true,
        usageGoals: ['Research', 'Academic study', 'Creative planning'],
        workspaceAppearance: 'warm-paper',
      },
    });

    const existingNotebooks = await prisma.notebook.count({
      where: { ownerId: user.id, isTrashed: false },
    });

    if (existingNotebooks === 0) {
      await this.seedDemoWorkspace(user.id);
    }

    return this.issueSession(user, false, deviceInfo);
  }

  private async seedDemoWorkspace(userId: number): Promise<void> {
    const folder = await prisma.folder.create({
      data: { userId, name: 'AI & Study Notes', color: '#2B4C7E', icon: 'folder' },
    });

    await Promise.all([
      prisma.notebook.create({
        data: {
          ownerId: userId,
          folderId: folder.id,
          title: 'Machine Learning & Transformers',
          description: 'Attention mechanisms, optimization notes, and architecture sketches.',
          coverColor: '#2B4C7E',
          pageSize: 'A4',
          defaultTemplateId: 'cornell-notes',
          defaultPaperBg: '#FAF8F4',
          isFavorite: true,
          pages: {
            create: [
              {
                title: 'Self-Attention & Scaling Laws',
                pageNumber: 1,
                sortOrder: 0,
                templateId: 'cornell-notes',
                paperBackground: '#FAF8F4',
                plainText:
                  'Scaled Dot-Product Attention computes Attention(Q, K, V) = softmax(QK^T / sqrt(d_k))V.\nKey insight: Dividing by sqrt(d_k) prevents softmax saturation in high dimensions.',
                richTextContent: {
                  type: 'doc',
                  content: [
                    {
                      type: 'heading',
                      attrs: { level: 2 },
                      content: [{ type: 'text', text: 'Self-Attention & Scaling Laws' }],
                    },
                    {
                      type: 'paragraph',
                      content: [
                        {
                          type: 'text',
                          text: 'Scaled Dot-Product Attention computes Attention(Q, K, V) = softmax(QK^T / sqrt(d_k))V.',
                        },
                      ],
                    },
                    {
                      type: 'bulletList',
                      content: [
                        {
                          type: 'listItem',
                          content: [
                            {
                              type: 'paragraph',
                              content: [
                                {
                                  type: 'text',
                                  text: 'Dividing by sqrt(d_k) keeps variance stable and avoids vanishing gradients.',
                                },
                              ],
                            },
                          ],
                        },
                        {
                          type: 'listItem',
                          content: [
                            {
                              type: 'paragraph',
                              content: [
                                {
                                  type: 'text',
                                  text: 'Multi-head projections let the model attend to multiple representation subspaces.',
                                },
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
                drawingData: {
                  strokes: [
                    {
                      id: 'demo-s1',
                      tool: 'rect',
                      color: '#2563EB',
                      width: 2.5,
                      opacity: 1,
                      points: [
                        { x: 110, y: 360 },
                        { x: 290, y: 440 },
                      ],
                      layerId: 'layer-ink',
                    },
                    {
                      id: 'demo-s2',
                      tool: 'arrow',
                      color: '#0F172A',
                      width: 2.5,
                      opacity: 1,
                      points: [
                        { x: 290, y: 400 },
                        { x: 390, y: 400 },
                      ],
                      layerId: 'layer-ink',
                    },
                    {
                      id: 'demo-s3',
                      tool: 'rect',
                      color: '#0D9488',
                      width: 2.5,
                      opacity: 1,
                      points: [
                        { x: 390, y: 360 },
                        { x: 580, y: 440 },
                      ],
                      layerId: 'layer-ink',
                    },
                  ],
                },
                stickyNotes: [
                  {
                    id: 'demo-sticky-1',
                    x: 470,
                    y: 120,
                    width: 230,
                    height: 150,
                    rotation: -1,
                    color: '#FEF08A',
                    content: 'Review: Compare FlashAttention memory hierarchy (SRAM vs HBM).',
                    zIndex: 30,
                    kind: 'ai',
                  },
                ],
              },
            ],
          },
        },
      }),
      prisma.notebook.create({
        data: {
          ownerId: userId,
          folderId: folder.id,
          title: 'Product Roadmap & Design Sprint',
          description: 'Kanban sprint goals, user research synthesis, and UI wireframes.',
          coverColor: '#0F766E',
          pageSize: 'A4',
          defaultTemplateId: 'dot-grid',
          defaultPaperBg: '#FFFFFF',
          isFavorite: true,
          pages: {
            create: [
              {
                title: 'Sprint Objectives',
                pageNumber: 1,
                sortOrder: 0,
                templateId: 'dot-grid',
                paperBackground: '#FFFFFF',
                plainText:
                  'Q4 Focus: Real-time stylus collaboration, PDF highlight sync, and automated weekly research digests.',
                richTextContent: {
                  type: 'doc',
                  content: [
                    {
                      type: 'heading',
                      attrs: { level: 2 },
                      content: [{ type: 'text', text: 'Sprint Objectives' }],
                    },
                    {
                      type: 'paragraph',
                      content: [
                        {
                          type: 'text',
                          text: 'Q4 Focus: Real-time stylus collaboration, PDF highlight sync, and automated weekly research digests.',
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        },
      }),
      prisma.task.createMany({
        data: [
          {
            userId,
            title: 'Review Transformer attention notes',
            priority: 'HIGH',
            status: 'TODO',
            dueDate: new Date(Date.now() + 2 * 86_400_000),
            tags: ['ML', 'Study'],
          },
          {
            userId,
            title: 'Summarize uploaded research PDF',
            priority: 'MEDIUM',
            status: 'IN_PROGRESS',
            dueDate: new Date(Date.now() + 4 * 86_400_000),
            tags: ['Research'],
          },
        ],
      }),
      prisma.flashcardDeck.create({
        data: {
          userId,
          title: 'Transformers Core Concepts',
          description: 'Demo spaced-repetition study deck',
          cards: {
            create: [
              {
                front: 'Why does scaled dot-product attention divide by sqrt(d_k)?',
                back: 'To prevent large dot-product magnitudes from pushing softmax into regions with tiny gradients.',
                difficulty: 'MEDIUM',
              },
              {
                front: 'What is the purpose of multi-head attention?',
                back: 'It allows the model to jointly attend to information from different representation subspaces.',
                difficulty: 'EASY',
              },
            ],
          },
        },
      }),
    ]);
    void invalidateUserAuthCache(userId);
  }

  async refreshToken(token: string): Promise<{ accessToken: string; refreshToken: string }> {
    const decoded = verifyRefreshToken(token);
    const oldTokenHash = hashToken(token, env.AUTH_TOKEN_SECRET);
    const storedToken = await authRepository.findRefreshToken(oldTokenHash);

    if (!storedToken || storedToken.userId !== decoded.userId || storedToken.revoked) {
      if (storedToken?.revoked) {
        await authRepository.revokeAllUserTokens(decoded.userId);
        logger.warn({ userId: decoded.userId }, 'Refresh token reuse detected');
      }
      throw AppError.unauthorized(MESSAGES.TOKEN_INVALID);
    }
    if (storedToken.expiresAt <= new Date()) {
      throw AppError.unauthorized(MESSAGES.TOKEN_EXPIRED);
    }

    const user = await authRepository.findById(decoded.userId);
    if (!user) throw AppError.unauthorized(MESSAGES.TOKEN_INVALID);
    this.assertCanAuthenticate(user);

    const payload: IJWTPayload = {
      userId: user.id,
      uuid: user.uuid,
      email: user.email,
      role: user.role,
    };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload, decoded.sessionType === 'extended');
    const expiresAt = getTokenExpiration(refreshToken);
    if (!expiresAt) throw AppError.internal('Could not determine session expiry');

    const rotated = await authRepository.rotateRefreshToken({
      oldTokenHash,
      userId: user.id,
      newTokenHash: hashToken(refreshToken, env.AUTH_TOKEN_SECRET),
      expiresAt,
      userAgent: storedToken.userAgent ?? undefined,
      ipAddress: storedToken.ipAddress ?? undefined,
    });

    if (!rotated) {
      await authRepository.revokeAllUserTokens(user.id);
      throw AppError.unauthorized(MESSAGES.TOKEN_INVALID);
    }

    return { accessToken, refreshToken };
  }

  async logout(userId: number, token?: string): Promise<void> {
    if (token) {
      await authRepository.revokeRefreshToken(hashToken(token, env.AUTH_TOKEN_SECRET), userId);
    } else {
      await authRepository.revokeAllUserTokens(userId);
    }
    logger.info({ userId }, 'User logged out');
  }

  async changePassword(
    userId: number,
    data: { currentPassword: string; newPassword: string }
  ): Promise<void> {
    const user = await authRepository.findById(userId);
    if (!user || !user.password || user.deletedAt) {
      throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    }

    if (!(await comparePassword(data.currentPassword, user.password))) {
      throw AppError.badRequest('Current password is incorrect');
    }
    if (await comparePassword(data.newPassword, user.password)) {
      throw AppError.badRequest('New password must be different from the current password');
    }

    await authRepository.updatePasswordAndRevokeSessions(
      userId,
      await hashPassword(data.newPassword)
    );
    logger.info({ userId }, 'Password changed');
  }

  async forgotPassword(emailInput: string): Promise<ChallengeResult> {
    const user = await authRepository.findByEmail(normalizeEmail(emailInput));
    if (!user || user.deletedAt || !user.password) {
      return { message: MESSAGES.PASSWORD_RESET_SENT };
    }

    const delivery = await this.createChallenge(
      user.id,
      user.email,
      OneTimeTokenType.PASSWORD_RESET,
      generateVerificationToken(),
      env.PASSWORD_RESET_TTL_MINUTES
    );
    logger.info({ userId: user.id }, 'Password reset requested');
    return { message: MESSAGES.PASSWORD_RESET_SENT, ...delivery };
  }

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const storedToken = await authRepository.findActiveOneTimeToken(
      hashToken(token, env.AUTH_TOKEN_SECRET),
      OneTimeTokenType.PASSWORD_RESET
    );
    if (!storedToken) throw AppError.badRequest(MESSAGES.INVALID_RESET_TOKEN);

    const completed = await authRepository.completePasswordReset(
      storedToken.id,
      storedToken.userId,
      await hashPassword(password)
    );
    if (!completed) throw AppError.badRequest(MESSAGES.INVALID_RESET_TOKEN);

    logger.info({ userId: storedToken.userId }, 'Password reset');
    return { message: MESSAGES.PASSWORD_RESET_SUCCESS };
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    const storedToken = await authRepository.findActiveOneTimeToken(
      hashToken(token, env.AUTH_TOKEN_SECRET),
      OneTimeTokenType.EMAIL_VERIFICATION
    );
    if (!storedToken) throw AppError.badRequest(MESSAGES.INVALID_VERIFICATION_TOKEN);

    const completed = await authRepository.completeEmailVerification(
      storedToken.id,
      storedToken.userId
    );
    if (!completed) throw AppError.badRequest(MESSAGES.INVALID_VERIFICATION_TOKEN);

    logger.info({ userId: storedToken.userId }, 'Email verified');
    return { message: MESSAGES.EMAIL_VERIFIED };
  }

  async resendVerification(emailInput: string): Promise<ChallengeResult> {
    const user = await authRepository.findByEmail(normalizeEmail(emailInput));
    if (!user || user.deletedAt) return { message: MESSAGES.VERIFICATION_SENT };
    if (user.isVerified) return { message: 'Email is already verified' };

    const delivery = await this.createChallenge(
      user.id,
      user.email,
      OneTimeTokenType.EMAIL_VERIFICATION,
      generateVerificationToken(),
      env.EMAIL_VERIFICATION_TTL_MINUTES
    );
    logger.info({ userId: user.id }, 'Verification challenge created');
    return { message: MESSAGES.VERIFICATION_SENT, ...delivery };
  }

  async sendOTP(emailInput: string): Promise<ChallengeResult> {
    const user = await authRepository.findByEmail(normalizeEmail(emailInput));
    if (!user || user.deletedAt) return { message: MESSAGES.OTP_SENT };

    const delivery = await this.createChallenge(
      user.id,
      user.email,
      OneTimeTokenType.OTP,
      generateOTP(6),
      env.OTP_TTL_MINUTES
    );
    logger.info({ userId: user.id }, 'OTP challenge created');
    return { message: MESSAGES.OTP_SENT, ...delivery };
  }

  async verifyOTP(emailInput: string, otp: string): Promise<{ message: string }> {
    const user = await authRepository.findByEmail(normalizeEmail(emailInput));
    if (!user || user.deletedAt) throw AppError.badRequest(MESSAGES.INVALID_OTP);

    const storedToken = await authRepository.findLatestActiveOneTimeToken(
      user.id,
      OneTimeTokenType.OTP
    );
    if (!storedToken || storedToken.attempts >= env.OTP_MAX_ATTEMPTS) {
      throw AppError.badRequest(MESSAGES.INVALID_OTP);
    }

    const candidateHash = hashToken(otp, env.AUTH_TOKEN_SECRET);
    if (!safeEqualTokenHashes(candidateHash, storedToken.tokenHash)) {
      await authRepository.recordFailedTokenAttempt(storedToken.id, env.OTP_MAX_ATTEMPTS);
      throw AppError.badRequest(MESSAGES.INVALID_OTP);
    }

    const consumed = await authRepository.completeOtpVerification(storedToken.id, user.id);
    if (!consumed) throw AppError.badRequest(MESSAGES.INVALID_OTP);

    logger.info({ userId: user.id }, 'OTP verified');
    return { message: MESSAGES.OTP_VERIFIED };
  }

  async getProfile(userId: number): Promise<ReturnType<typeof toUserResponse>> {
    const user = await authRepository.findById(userId);
    if (!user || user.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    return toUserResponse(user);
  }

  async updateProfile(
    userId: number,
    data: { name?: string; username?: string; phone?: string }
  ): Promise<ReturnType<typeof toUserResponse>> {
    const username = normalizeUsername(data.username);
    if (username) {
      const existingUser = await authRepository.findByUsername(username);
      if (existingUser && existingUser.id !== userId) {
        throw AppError.conflict(MESSAGES.USERNAME_ALREADY_EXISTS);
      }
    }

    try {
      const user = await authRepository.updateProfile(userId, { ...data, username });
      logger.info({ userId }, 'Profile updated');
      return toUserResponse(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict(MESSAGES.USERNAME_ALREADY_EXISTS);
      }
      throw error;
    }
  }

  async updateProfileImage(
    userId: number,
    avatarUrl: string
  ): Promise<{ user: ReturnType<typeof toUserResponse>; previousAvatar: string | null }> {
    const existingUser = await authRepository.findById(userId);
    if (!existingUser || existingUser.deletedAt) {
      throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    }
    const user = await authRepository.updateProfile(userId, { avatar: avatarUrl });
    logger.info({ userId }, 'Profile image updated');
    return { user: toUserResponse(user), previousAvatar: existingUser.avatar };
  }

  async deleteProfileImage(userId: number): Promise<string | null> {
    const existingUser = await authRepository.findById(userId);
    if (!existingUser || existingUser.deletedAt) {
      throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    }
    await authRepository.updateProfile(userId, { avatar: null });
    logger.info({ userId }, 'Profile image deleted');
    return existingUser.avatar;
  }

  async deleteAccount(userId: number, password: string): Promise<string | null> {
    const user = await authRepository.findById(userId);
    if (!user || !user.password || user.deletedAt) {
      throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    }
    if (!(await comparePassword(password, user.password))) {
      throw AppError.badRequest('Password is incorrect');
    }

    await authRepository.softDelete(userId);
    logger.info({ userId }, 'Account deleted');
    return user.avatar;
  }

  async getLoginHistory(
    userId: number,
    options?: { take?: number; skip?: number }
  ): Promise<{ data: unknown[] }> {
    return { data: await authRepository.getLoginHistory(userId, options) };
  }
}

export const authService = new AuthService();
