import jwt from 'jsonwebtoken';
import { jwtConfig } from '@/config/jwt';
import { IJWTPayload, ITokenPayload } from '@/interfaces';

const signingOptions = {
  algorithm: jwtConfig.algorithm,
  issuer: jwtConfig.issuer,
  audience: jwtConfig.audience,
} as const;

export const generateAccessToken = (payload: IJWTPayload): string => {
  return jwt.sign({ ...payload, tokenType: 'access' }, jwtConfig.access.secret, {
    ...signingOptions,
    expiresIn: jwtConfig.access.expiresIn as jwt.SignOptions['expiresIn'],
  });
};

export const generateRefreshToken = (payload: IJWTPayload, rememberMe = false): string => {
  return jwt.sign(
    {
      ...payload,
      tokenType: 'refresh',
      sessionType: rememberMe ? 'extended' : 'standard',
    },
    jwtConfig.refresh.secret,
    {
      ...signingOptions,
      expiresIn: (rememberMe
        ? jwtConfig.refresh.rememberExpiresIn
        : jwtConfig.refresh.expiresIn) as jwt.SignOptions['expiresIn'],
    }
  );
};

const verifyToken = (
  token: string,
  secret: string,
  expectedType: ITokenPayload['tokenType']
): ITokenPayload => {
  const payload = jwt.verify(token, secret, {
    algorithms: [jwtConfig.algorithm],
    issuer: jwtConfig.issuer,
    audience: jwtConfig.audience,
  }) as ITokenPayload;

  if (payload.tokenType !== expectedType) {
    throw new jwt.JsonWebTokenError('Invalid token type');
  }

  return payload;
};

export const verifyAccessToken = (token: string): ITokenPayload => {
  return verifyToken(token, jwtConfig.access.secret, 'access');
};

export const verifyRefreshToken = (token: string): ITokenPayload => {
  return verifyToken(token, jwtConfig.refresh.secret, 'refresh');
};

export const decodeToken = (token: string): ITokenPayload | null => {
  const decoded = jwt.decode(token);
  return decoded && typeof decoded === 'object' ? (decoded as ITokenPayload) : null;
};

export const getTokenExpiration = (token: string): Date | null => {
  const decoded = decodeToken(token);
  return decoded?.exp ? new Date(decoded.exp * 1000) : null;
};
