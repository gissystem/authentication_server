import { Credential } from '../models/Credential.js';

// The SuperAdmin portal's "Choose School" list: each school name and the URL of
// its backend. It is stored on the SuperAdmin credential's `url` field as a JSON
// object, { "NCS": "https://ncs...", ... }, which login returns as is.
// Deleting an entry only takes it off this list: the school's server, data and
// logins are not touched.

const MAX_TITLE = 60;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

class ServersError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Also reads values wrapped in single quotes or stringified twice, as the
// portal's login always has.
function parseServers(raw) {
  let value = String(raw ?? '').trim();
  try {
    for (let i = 0; i < 2 && typeof value === 'string'; i += 1) {
      value = JSON.parse(value.replace(/^'([\s\S]*)'$/, '$1'));
    }
  } catch {
    value = null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ServersError(500, 'The school list on this login is not readable. Nothing was changed.');
  }
  return Object.entries(value).map(([title, url]) => ({ title, url: String(url) }));
}

function cleanTitle(raw) {
  const title = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!title) throw new ServersError(400, 'School name is required');
  if (title.length > MAX_TITLE) throw new ServersError(400, `School name can be at most ${MAX_TITLE} characters`);
  return title;
}

function cleanUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? '').trim());
  } catch {
    throw new ServersError(400, 'Enter the full backend URL, e.g. https://my-school.herokuapp.com');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    throw new ServersError(400, 'The backend URL must start with https://');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new ServersError(400, 'The backend URL can only be an address, without a login, ? or #');
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

const sameUrl = (a, b) => String(a).trim().replace(/\/+$/, '').toLowerCase() === String(b).trim().replace(/\/+$/, '').toLowerCase();

function assertFree(servers, { title, url }) {
  const byTitle = servers.find((s) => s.title.trim().toLowerCase() === title.toLowerCase());
  if (byTitle) throw new ServersError(409, `"${byTitle.title}" is already in the list`);
  const byUrl = servers.find((s) => sameUrl(s.url, url));
  if (byUrl) throw new ServersError(409, `This URL is already in the list as "${byUrl.title}"`);
}

// Writes only if the list is still the one that was read, so two changes at the
// same time can never drop a school from it.
async function saveServers(admin, servers) {
  const result = await Credential.updateOne(
    { _id: admin._id, url: admin.url },
    { $set: { url: JSON.stringify(Object.fromEntries(servers.map((s) => [s.title, s.url]))) } }
  );
  if (result.matchedCount !== 1) {
    throw new ServersError(409, 'The school list was changed by someone else. Reload and try again.');
  }
}

const handle = (fn) => async (req, res) => {
  try {
    const { status = 200, ...body } = await fn(req);
    return res.status(status).json({ ok: true, ...body });
  } catch (error) {
    if (error instanceof ServersError) return res.status(error.status).json({ ok: false, error: error.message });
    console.error('Error in school list:', error);
    return res.status(500).json({ ok: false, error: 'Could not update the school list' });
  }
};

export const listServers = handle(async (req) => ({ servers: parseServers(req.admin.url) }));

// Body: { title, url }
export const addServer = handle(async (req) => {
  const servers = parseServers(req.admin.url);
  const server = { title: cleanTitle(req.body?.title), url: cleanUrl(req.body?.url) };
  assertFree(servers, server);
  const next = [...servers, server];
  await saveServers(req.admin, next);
  return { status: 201, server, servers: next };
});

// Body: { title }
export const deleteServer = handle(async (req) => {
  const servers = parseServers(req.admin.url);
  const next = servers.filter((s) => s.title !== String(req.body?.title ?? ''));
  if (next.length === servers.length) throw new ServersError(404, 'This school is no longer in the list. Reload and try again.');
  if (!next.length) throw new ServersError(409, 'The last school cannot be deleted. Add another one first.');
  await saveServers(req.admin, next);
  return { servers: next };
});

// Body: { currentTitle, title, url }
export const updateServer = handle(async (req) => {
  const servers = parseServers(req.admin.url);
  const index = servers.findIndex((s) => s.title === String(req.body?.currentTitle ?? ''));
  if (index < 0) throw new ServersError(404, 'This school is no longer in the list. Reload and try again.');
  const server = { title: cleanTitle(req.body?.title), url: cleanUrl(req.body?.url) };
  assertFree(servers.filter((_, i) => i !== index), server);
  const next = servers.map((s, i) => (i === index ? server : s));
  await saveServers(req.admin, next);
  return { server, servers: next };
});
