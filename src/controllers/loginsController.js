import { Credential } from '../models/Credential.js';
import { APP_IDS } from '../config/constants.js';

// Keeps logins in step with the School Backend that owns them: a Director's
// branch access, and people who were deleted there. New logins are created by
// /import. A login of another school or of a SuperAdmin is never touched.
// Body of all three: { url, logins: [{ userId, schoolBranchId, ... }] }

const FIELDS = ['password', 'firstName', 'lastName', 'title'];

const branchIds = (raw) => (Array.isArray(raw) ? raw : [raw]).map((id) => String(id ?? '').trim()).filter(Boolean);
const cleanUrl = (raw) => String(raw ?? '').trim().replace(/\/+$/, '').toLowerCase();

function isOwn(credential, login, url) {
  if (credential.appId?.includes(APP_IDS.SuperAdmin)) return false;
  // `url` can also be a JSON list with one address per app
  if (cleanUrl(url) && cleanUrl(credential.url).includes(cleanUrl(url))) return true;
  const wanted = [...branchIds(login.schoolBranchId), ...branchIds(login.previousBranchId)];
  return branchIds(credential.schoolBranchId).some((id) => wanted.includes(id));
}

// The credential sign-in would use for each login, and whether it is this school's.
async function readLogins(req) {
  const { url, logins } = req.body || {};
  const list = (Array.isArray(logins) ? logins : []).filter((l) => l?.userId).slice(0, 500);
  return Promise.all(
    list.map(async (login) => {
      const userId = String(login.userId).trim();
      const credential = await Credential.findOne({ userId }).lean();
      return { login: { ...login, userId }, credential, own: Boolean(credential) && isOwn(credential, login, url) };
    })
  );
}

const handle = (fn) => async (req, res) => {
  try {
    const { status = 200, ...body } = await fn(await readLogins(req));
    return res.status(status).json({ ok: status === 200, ...body });
  } catch (error) {
    console.error('Error in logins sync:', error.message);
    return res.status(500).json({ ok: false, error: 'LOGINS_FAILED', message: error.message });
  }
};

function statusOf({ login, credential, own }) {
  if (!credential) return 'missing';
  if (!own) return 'other_school';
  const same =
    credential.password === String(login.password ?? '') &&
    branchIds(credential.schoolBranchId).sort().join() === branchIds(login.schoolBranchId).sort().join();
  return same ? 'ok' : 'different';
}

// -> { logins: [{ userId, status: 'ok' | 'different' | 'missing' | 'other_school' }] }
export const checkLogins = handle(async (items) => ({
  logins: items.map((item) => ({ userId: item.login.userId, status: statusOf(item) })),
}));

// Updates the given fields and the branch access. Nothing is written if one of
// the logins is missing or not this school's.
export const updateLogins = handle(async (items) => {
  const bad = items.filter((i) => !i.own);
  if (bad.length) {
    return {
      status: 409,
      error: 'NOT_UPDATED',
      logins: bad.map((item) => ({ userId: item.login.userId, status: statusOf(item) })),
    };
  }
  if (items.length === 0) return { updated: 0 };
  await Credential.bulkWrite(
    items.map(({ login, credential }) => ({
      updateOne: {
        filter: { _id: credential._id },
        update: {
          $set: {
            ...Object.fromEntries(FIELDS.filter((f) => login[f]).map((f) => [f, String(login[f])])),
            schoolBranchId: branchIds(login.schoolBranchId),
          },
        },
      },
    }))
  );
  return { updated: items.length };
});

// Logins that are already gone, or not this school's, are skipped.
export const deleteLogins = handle(async (items) => {
  const ids = items.filter((i) => i.own).map((i) => i.credential._id);
  const result = await Credential.deleteMany({ _id: { $in: ids } });
  return { deleted: result.deletedCount ?? 0 };
});
