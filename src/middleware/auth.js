import jwt from 'jsonwebtoken';

// School Backends sign a short token for these calls with the JWT_SECRET both
// servers already share, so no extra setting is needed. The audience keeps user
// tokens, signed with the same secret, out.
function isFromBackend(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    return Boolean(jwt.verify(token, process.env.JWT_SECRET, { audience: 'auth-server' }));
  } catch {
    return false;
  }
}

export function requireBackend(req, res, next) {
  if (isFromBackend(req)) return next();
  return res.status(401).json({ error: "The Backend's JWT_SECRET_KEY does not match this server's JWT_SECRET" });
}

// When WEBHOOK_SECRET is configured, callers must send it in the
// x-webhook-secret header. Left open when unset so existing deployments keep working.
export function requireWebhookSecret() {
  return function requireWebhookSecretMiddleware(req, res, next) {
    const secret = process.env.WEBHOOK_SECRET;
    if (secret && req.headers['x-webhook-secret'] !== secret && !isFromBackend(req)) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }
    return next();
  };
}

export function extractCredentialsFromBody() {
  return function extractCredentialsMiddleware(req, res, next) {
    const { userId, password, url, firstName, fname, lastName, title, email, schoolBranchId, editMode } = req.body || {};


    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    if (!password) {
      return res.status(400).json({ error: 'password is required' });
    }

    if (!url) {
      return res.status(400).json({ error: 'url is required' });
    }

    req.credentials = {
      userId,
      password,
      url,
      firstName: (firstName || fname || '').trim(),
      lastName: (lastName || '').trim(),
      title: (title || '').trim(),
      email: (email || '').trim(),
      schoolBranchId: Array.isArray(schoolBranchId) ? schoolBranchId : (schoolBranchId ? [schoolBranchId] : []),
      editMode: editMode === true || editMode === 'true',
    };

    return next();
  };
}
