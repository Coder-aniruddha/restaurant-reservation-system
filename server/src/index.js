import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import User from './models/User.js';
import RestaurantTable from './models/RestaurantTable.js';
import MenuItem from './models/MenuItem.js';
import authRoutes from './routes/auth.js';
import reservationRoutes from './routes/reservations.js';
import tableRoutes from './routes/tables.js';
import menuRoutes from './routes/menu.js';
import orderRoutes from './routes/orders.js';
import customerRoutes from './routes/customers.js';
import paymentRoutes, { handleStripeWebhook } from './routes/payments.js';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const localDataDirectory = process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local');
const localConfigPath = path.join(localDataDirectory, 'TerracottaReservations', 'server.env');
dotenv.config({ path: path.join(serverDirectory, '..', '.env') });
if (process.env.NODE_ENV !== 'production') {
  if (process.env.JWT_SECRET === 'replace-with-a-long-random-secret') delete process.env.JWT_SECRET;
  if (process.env.ADMIN_PASSWORD === 'change-this-password') delete process.env.ADMIN_PASSWORD;
  dotenv.config({ path: localConfigPath });
}

const app = express();
const port = process.env.PORT || 5000;

const jwtSecretIsInvalid = !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32;
const adminCredentialsAreMissing = !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD;

if (process.env.NODE_ENV === 'production' && (jwtSecretIsInvalid || adminCredentialsAreMissing)) {
  console.error('Production requires JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD in the server environment.');
  process.exit(1);
}

if (process.env.NODE_ENV !== 'production' && (jwtSecretIsInvalid || adminCredentialsAreMissing)) {
  const generated = {};
  if (jwtSecretIsInvalid) generated.JWT_SECRET = randomBytes(48).toString('base64url');
  if (!process.env.ADMIN_EMAIL) {
    generated.ADMIN_EMAIL = `admin-${randomBytes(4).toString('hex')}@terracotta.local`;
  }
  if (!process.env.ADMIN_PASSWORD) generated.ADMIN_PASSWORD = randomBytes(24).toString('base64url');
  if (!process.env.ADMIN_NAME) generated.ADMIN_NAME = 'Terracotta Admin';
  Object.assign(process.env, generated);

  try {
    const directory = path.dirname(localConfigPath);
    mkdirSync(directory, { recursive: true });
    const existing = existsSync(localConfigPath) ? readFileSync(localConfigPath, 'utf8').trimEnd() : '';
    const entries = Object.entries(generated).map(([key, value]) => `${key}=${value}`).join('\n');
    writeFileSync(localConfigPath, [existing, entries].filter(Boolean).join('\n') + '\n', { mode: 0o600 });
    console.log(`Local development settings saved outside the project at ${localConfigPath}`);
  } catch (error) {
    console.error('Unable to save local development settings:', error.message);
    process.exit(1);
  }
}

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:4200' }));
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), handleStripeWebhook);
app.use(express.json({ limit: '20kb' }));
app.get('/api/health', (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  return res.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? 'ok' : 'unavailable',
    database: databaseConnected ? 'connected' : 'disconnected',
  });
});
app.use('/api/auth', authRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/tables', tableRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/payments', paymentRoutes);

const clientDirectory = path.join(serverDirectory, '..', '..', 'client', 'dist', 'terracotta', 'browser');
app.use(express.static(clientDirectory));
app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
  res.sendFile(path.join(clientDirectory, 'index.html'), (error) => {
    if (error) {
      res.status(404).json({
        message: 'Frontend build not found. Run "npm run build" before starting the production server.',
      });
    }
  });
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, 'body')) {
    return res.status(400).json({ message: 'Request body must be valid JSON.' });
  }
  console.error(error.name, error.message);
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(error.errors).map((item) => item.message).join(' ') });
  }
  if (error.name === 'CastError') return res.status(400).json({ message: 'Invalid record identifier.' });
  return res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

async function seedInitialData() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await User.updateOne(
      { email: ADMIN_EMAIL.toLowerCase() },
      {
        $setOnInsert: {
          name: ADMIN_NAME || 'Restaurant Admin',
          email: ADMIN_EMAIL.toLowerCase(),
          password: await bcrypt.hash(ADMIN_PASSWORD, 12),
          role: 'admin',
        },
      },
      { upsert: true }
    );
  }
  if (await RestaurantTable.countDocuments() === 0) {
    await RestaurantTable.insertMany([
      { number: '01', seats: 2, section: 'Window' },
      { number: '02', seats: 2, section: 'Window' },
      { number: '03', seats: 4, section: 'Main dining' },
      { number: '04', seats: 4, section: 'Main dining' },
      { number: '05', seats: 6, section: 'Garden' },
      { number: '06', seats: 8, section: 'Private room' },
    ]);
  }
  if (await MenuItem.countDocuments() === 0) {
    await MenuItem.insertMany([
      { name: 'Burrata & Heirloom Tomato', description: 'Creamy burrata, ripe tomatoes, basil, and toasted sourdough.', category: 'Small plates', priceCents: 1600, imageUrl: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=85' },
      { name: 'Crispy Artichokes', description: 'Lemon, herbs, and a little parmesan.', category: 'Small plates', priceCents: 1200, imageUrl: 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=900&q=85' },
      { name: 'Wild Mushroom Risotto', description: 'Slow-stirred arborio rice, seasonal mushrooms, and aged parmesan.', category: 'Mains', priceCents: 2400, imageUrl: 'https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=900&q=85' },
      { name: 'Roast Chicken', description: 'Herb-roasted chicken, crispy potatoes, and pan jus.', category: 'Mains', priceCents: 2800, imageUrl: 'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=900&q=85' },
      { name: 'Handmade Pappardelle', description: 'Slow-braised tomato, basil, and fresh ricotta.', category: 'Mains', priceCents: 2200, imageUrl: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=900&q=85' },
      { name: 'Olive Oil Cake', description: 'Citrus cream and fresh berries.', category: 'Desserts', priceCents: 1000, imageUrl: 'https://images.unsplash.com/photo-1606890737304-57a1ca8a5b62?auto=format&fit=crop&w=900&q=85' },
    ]);
  }
  const starterImages = [
    ['Burrata & Heirloom Tomato', 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=85', ''],
    ['Crispy Artichokes', 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=85'],
    ['Wild Mushroom Risotto', 'https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=900&q=85'],
    ['Roast Chicken', 'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=85'],
    ['Handmade Pappardelle', 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1432139555190-58524dae6a55?auto=format&fit=crop&w=900&q=85'],
    ['Olive Oil Cake', 'https://images.unsplash.com/photo-1606890737304-57a1ca8a5b62?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=85'],
  ];
  await Promise.all(starterImages.map(([name, imageUrl, previousImageUrl]) => {
    const imageFilters = [{ imageUrl: '' }, { imageUrl: { $exists: false } }];
    if (previousImageUrl) imageFilters.push({ imageUrl: previousImageUrl });
    return MenuItem.updateOne(
      { name, $or: imageFilters },
      { $set: { imageUrl } },
    );
  }));
}

try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/terracotta');
  await seedInitialData();
  app.listen(port, () => console.log(`Restaurant API listening on port ${port}`));
} catch (error) {
  console.error('Unable to start restaurant API:', error);
  process.exitCode = 1;
}
