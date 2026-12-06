import { OneTimeTokenType } from '@prisma/client';
import { env } from '@/config';
import { AppError } from '@/helpers/error.helper';
import { logger } from '@/logger';

interface AuthChallengeDelivery {
  type: OneTimeTokenType;
  recipient: string;
  token: string;
  expiresAt: Date;
}

export interface AuthDeliveryResult {
  developmentToken?: string;
}

class AuthDeliveryService {
  async deliver(challenge: AuthChallengeDelivery): Promise<AuthDeliveryResult> {
    if (env.AUTH_TOKEN_DELIVERY === 'development') {
      return { developmentToken: challenge.token };
    }

    if (!env.AUTH_DELIVERY_WEBHOOK_URL) {
      throw AppError.serviceUnavailable('Authentication notification delivery is not configured');
    }

    try {
      const response = await fetch(env.AUTH_DELIVERY_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(env.AUTH_DELIVERY_WEBHOOK_SECRET && {
            authorization: `Bearer ${env.AUTH_DELIVERY_WEBHOOK_SECRET}`,
          }),
        },
        body: JSON.stringify({
          event: challenge.type,
          recipient: challenge.recipient,
          token: challenge.token,
          expiresAt: challenge.expiresAt.toISOString(),
        }),
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        logger.error(
          { statusCode: response.status, challengeType: challenge.type },
          'Authentication notification webhook rejected a challenge'
        );
        throw AppError.badGateway('Authentication notification delivery failed');
      }

      return {};
    } catch (error) {
      if (error instanceof AppError) throw error;

      logger.error(
        { error, challengeType: challenge.type },
        'Authentication notification webhook failed'
      );
      throw AppError.badGateway('Authentication notification delivery failed');
    }
  }
}

export const authDeliveryService = new AuthDeliveryService();
