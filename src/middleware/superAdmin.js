import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Credential } from '../models/Credential.js';
import { APP_IDS } from '../config/constants.js';

// Only a signed-in SuperAdmin. School backends sign their own tokens with the
// same secret, so the token must also point (sub) at a SuperAdmin credential.
export async function requireSuperAdmin(req, res, next) {
  const raw = String(req.headers.authorization || '');
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : raw;

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ ok: false, error: 'Sign in again' });
  }

  const admin =
    payload.applicationID === APP_IDS.SuperAdmin && mongoose.isValidObjectId(payload.sub)
      ? await Credential.findOne({ _id: payload.sub, appId: APP_IDS.SuperAdmin }).lean()
      : null;
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'Only a SuperAdmin can manage schools' });
  }

  req.admin = admin;
  return next();
}
