import rateLimit from 'express-rate-limit';

function getClientIp(req) {
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.split(',')[0].trim();
  }
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).replace(/^::ffff:/, '');
}

export const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 64);
    return `${getClientIp(req)}:${username || 'anon'}`;
  },
  message: {
    error: 'Muitas tentativas de login para esta conta. Aguarde 15 minutos e tente novamente.'
  }
});

export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => getClientIp(req),
  message: {
    error: 'Limite de tentativas de acesso atingido nesta rede. Aguarde alguns minutos.'
  }
});

export const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || getClientIp(req),
  message: {
    error: 'Muitas tentativas de alteração de senha. Aguarde 15 minutos.'
  }
});

export const sensitiveLookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || getClientIp(req),
  message: {
    error: 'Muitas consultas em sequência. Aguarde alguns segundos.'
  }
});