import rateLimit from 'express-rate-limit';

export function getClientIp(req) {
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

export const badgeLoginBurstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    error: 'Muitas leituras NFC em sequência. Aguarde um minuto e tente novamente.'
  }
});

export const badgeLoginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    error: 'Muitas tentativas inválidas com crachá NFC nesta rede. Aguarde 15 minutos ou entre com usuário e senha.'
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

export const jukeboxRequestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || getClientIp(req),
  message: {
    error: 'Muitos pedidos em sequência neste totem. Aguarde alguns segundos.'
  }
});

export const jukeboxSuggestionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || getClientIp(req),
  message: {
    error: 'Limite temporário de sugestões atingido neste terminal. Aguarde alguns minutos.'
  }
});

export const publicReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    code: 'RATE_LIMITED',
    message: 'Muitas requisições em sequência. Tente novamente em instantes.',
    details: {}
  }
});

export const publicContactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    code: 'RATE_LIMITED',
    message: 'Limite de envios atingido. Aguarde 15 minutos para enviar uma nova mensagem.',
    details: {}
  }
});

export const publicCareersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    code: 'RATE_LIMITED',
    message: 'Limite de envios de currículo atingido. Aguarde 15 minutos e tente novamente.',
    details: {}
  }
});

export const clientAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => getClientIp(req),
  message: {
    code: 'RATE_LIMITED',
    message: 'Muitas tentativas em sequência. Aguarde 15 minutos e tente novamente.',
    details: {}
  }
});

const staffKey = (req) => req.user?.id ? 'staff:' + req.user.id : 'ip:' + getClientIp(req);
const clientKey = (req) => req.client?.id ? 'client:' + req.client.id : 'ip:' + getClientIp(req);

export function createOperationLimiter({ limit, windowMs = 60000, keyGenerator = staffKey, message = 'Muitas requisi\u00e7\u00f5es em sequ\u00eancia. Tente novamente em instantes.', skipSuccessfulRequests = false }) {
  return rateLimit({
    limit, windowMs, keyGenerator, skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED', error: message, message }
  });
}

export const staffSearchLimiter = createOperationLimiter({ limit: 180 });
export const staffUploadLimiter = createOperationLimiter({ limit: 30 });
export const clientUploadLimiter = createOperationLimiter({ limit: 12, keyGenerator: clientKey });
export const reportGenerationLimiter = createOperationLimiter({ limit: 15 });
export const marketingTranslateLimiter = createOperationLimiter({ limit: 90 });
export const chatWriteLimiter = createOperationLimiter({ limit: 120 });
export const publicEventConnectLimiter = createOperationLimiter({ limit: 60, keyGenerator: getClientIp });
export const printDeviceFailureLimiter = createOperationLimiter({ limit: 120, keyGenerator: getClientIp, skipSuccessfulRequests: true });
export const printDeviceLimiter = createOperationLimiter({ limit: 180, keyGenerator: (req) => req.printStation.id });
