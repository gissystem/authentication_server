import jwt from 'jsonwebtoken';
import { Credential } from '../models/Credential.js';

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('Missing JWT_SECRET');

  const expiresIn = process.env.JWT_EXPIRES_IN || '2d';

  return jwt.sign(
    {
      role: user.title,
      // Never send an ID containing whitespace back to clients.
      userId: user.userId != null ? String(user.userId).replace(/\s+/g, '') : user.userId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      applicationID: user.appId,
      schoolBranchId: user.schoolBranchId
    },
    secret,
    {
      subject: String(user._id),
      expiresIn,
    }
  );
}

export async function loginWithCredential(req, res) {
  console.log(req.body);
  const { employeeID, parentID, childID, email, password, applicationID } = req.body;

  const rawUserId = employeeID || parentID || childID;
  // Remove every whitespace character from the ID (leading, trailing and in between),
  // e.g. " AB 12 34 " -> "AB1234".
  const userId = rawUserId != null ? String(rawUserId).replace(/\s+/g, '') : '';

  if (!password || (!userId && !email)) {
    return res.status(400).json({ error: 'Identification (email or ID) and password are required' });
  }

  if (!applicationID) {
    return res.status(400).json({ error: 'applicationID is required' });
  }

  let user;
  if (email) {
    user = await Credential.findOne({ email: email.toLowerCase().trim() });
  } else {
    user = await Credential.findOne({ userId });
    // Fallback for credentials that were stored with spaces inside the ID.
    const trimmedUserId = String(rawUserId).trim();
    if (!user && trimmedUserId !== userId) {
      user = await Credential.findOne({ userId: trimmedUserId });
    }
  }

  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  // Credential stores password as plain text
  if (user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  if (!Array.isArray(user.appId) || !user.appId.includes(applicationID)) {
    return res.status(403).json({ error: 'Access denied: User does not have access to this application' });
  }

  const token = signToken({ ...user.toObject(), appId: applicationID });

  let backendUrl = user.url;
  try {
    const parsedUrls = JSON.parse(user.url);
    if (Array.isArray(parsedUrls)) {
      const matchedUrl = parsedUrls.find(u => u.name === applicationID);
      if (matchedUrl && matchedUrl.value) {
        backendUrl = matchedUrl.value;
      }
    }
  } catch (error) {
    // If parsing fails, user.url is likely a simple string, so we use it as is
  }

  return res.json({
    token,
    url: backendUrl,
  });
}
