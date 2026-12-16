import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { env } from '../config/env.js';
import { getCollections } from '../config/db.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      plan: user.plan || 'free',
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeUser(user) {
  const today = getTodayKey();
  const queriesToday = user.usageDate === today ? user.queriesToday || 0 : 0;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    plan: user.plan || 'free',
    isDemo: Boolean(user.isDemo),
    queriesToday,
    createdAt: user.createdAt,
  };
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    if (!ObjectId.isValid(decoded.sub)) {
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }

    const { users } = getCollections();
    const user = await users.findOne({ _id: new ObjectId(decoded.sub) });
    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}
