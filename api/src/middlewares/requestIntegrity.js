const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CLIENT_OR_PUBLIC_PATH = /^\/(?:public|client-auth|client-account|client)(?:\/|$)/;

function getOrigin(value) {
  try { return new URL(String(value)).origin; }
  catch { return null; }
}

export function createCookieWriteGuard(staffOrigins) {
  const allowed = new Set(staffOrigins.map(getOrigin).filter(Boolean));

  return function cookieWriteGuard(req, res, next) {
    if (SAFE_METHODS.has(req.method) || CLIENT_OR_PUBLIC_PATH.test(req.path)) return next();

    const authEntry = /^\/auth\/(?:login|badge-login|logout)$/.test(req.path);
    const hasStaffCookie = Boolean(req.cookies?.token);
    const origin = req.get('Origin');
    const referer = req.get('Referer');
    const fetchSite = req.get('Sec-Fetch-Site');

    if (!hasStaffCookie && !(authEntry && (origin || referer || fetchSite))) return next();

    if (origin) {
      if (origin !== 'null' && allowed.has(origin) && fetchSite !== 'cross-site') return next();
    } else if (referer) {
      if (allowed.has(getOrigin(referer)) && fetchSite !== 'cross-site') return next();
    } else if (fetchSite === 'same-origin') {
      return next();
    }

    return res.status(403).json({ error: 'Origem não autorizada para esta operação.' });
  };
}
