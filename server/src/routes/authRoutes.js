import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getCollections } from '../config/db.js';
import { getPlanLimits } from '../config/env.js';
import { requireAuth, sanitizeUser, signAuthToken } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0].message, 400);
    }

    const { name, email, password } = parsed.data;
    const { users } = getCollections();

    const existing = await users.findOne({ email });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      name,
      email,
      passwordHash,
      plan: 'free',
      isDemo: false,
      queriesToday: 0,
      usageDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date(),
    };

    const result = await users.insertOne(newUser);
    const createdUser = { ...newUser, _id: result.insertedId };
    const token = signAuthToken(createdUser);

    res.status(201).json({
      token,
      user: sanitizeUser(createdUser),
      limits: getPlanLimits(createdUser.plan),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0].message, 400);
    }

    const { email, password } = parsed.data;
    const { users } = getCollections();
    const user = await users.findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError('Invalid email or password.', 401);
    }

    const token = signAuthToken(user);
    res.json({
      token,
      user: sanitizeUser(user),
      limits: getPlanLimits(user.plan),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Instant Demo User login for placement recruiters & quick evaluation.
 */
router.post('/demo', async (req, res, next) => {
  try {
    const { users } = getCollections();
    const demoEmail = 'demo@documind.ai';
    let user = await users.findOne({ email: demoEmail });

    if (!user) {
      const passwordHash = await bcrypt.hash('DemoPass123!', 10);
      const doc = {
        name: 'Recruiter Demo',
        email: demoEmail,
        passwordHash,
        plan: 'free',
        isDemo: true,
        queriesToday: 0,
        usageDate: new Date().toISOString().slice(0, 10),
        createdAt: new Date(),
      };
      const result = await users.insertOne(doc);
      user = { ...doc, _id: result.insertedId };
    }

    const token = signAuthToken(user);
    res.json({
      token,
      user: sanitizeUser(user),
      limits: getPlanLimits(user.plan),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { documents } = getCollections();
    const documentCount = await documents.countDocuments({ userId: req.user._id.toString() });

    res.json({
      user: sanitizeUser(req.user),
      limits: getPlanLimits(req.user.plan),
      documentCount,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Simulates SaaS subscription upgrade/downgrade for demonstrating quota tiers.
 */
router.post('/plan', requireAuth, async (req, res, next) => {
  try {
    const targetPlan = req.body?.plan === 'pro' ? 'pro' : 'free';
    const { users } = getCollections();

    await users.updateOne(
      { _id: req.user._id },
      { $set: { plan: targetPlan, updatedAt: new Date() } }
    );

    const updated = await users.findOne({ _id: req.user._id });
    res.json({
      user: sanitizeUser(updated),
      limits: getPlanLimits(updated.plan),
      message: `Switched workspace plan to ${targetPlan.toUpperCase()}.`,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
