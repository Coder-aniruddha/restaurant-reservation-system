import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import Reservation from '../src/models/Reservation.js';
import User from '../src/models/User.js';
import test, { after, before } from 'node:test';

const databaseName = `terracotta_test_${randomUUID().replaceAll('-', '')}`;
const mongoUri = new URL(process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017');
mongoUri.pathname = `/${databaseName}`;
mongoUri.searchParams.set('serverSelectionTimeoutMS', '5000');
const testMongoUri = mongoUri.toString();
const testAdminEmail = `admin-${randomUUID()}@example.test`;
const testAdminPassword = randomBytes(24).toString('base64url');
const testGuestEmail = `guest-${randomUUID()}@example.test`;
const testGuestPassword = randomBytes(24).toString('base64url');
const serverDirectory = fileURLToPath(new URL('..', import.meta.url));
const serverEntry = fileURLToPath(new URL('../src/index.js', import.meta.url));

let serverProcess;
let apiBaseUrl;
let serverOutput = '';

async function findAvailablePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const address = listener.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not allocate a port for the API integration test.');
  }
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const responseBody = await response.json();
  return { response, body: responseBody };
}

async function expectStatus(path, expectedStatus, options = {}) {
  const { response, body } = await request(path, options);
  assert.equal(response.status, expectedStatus, body.message || `Unexpected status for ${path}`);
  return body;
}

async function waitForApi() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error(`Test API exited early.\n${serverOutput}`);
    }
    try {
      const { response, body } = await request('/api/health');
      if (response.ok && body.database === 'connected') return;
    } catch {
      await delay(150);
      continue;
    }
    await delay(150);
  }
  throw new Error(`Timed out waiting for the test API.\n${serverOutput}`);
}

before(async () => {
  await mongoose.connect(testMongoUri);
  const port = await findAvailablePort();
  apiBaseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: serverDirectory,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      MONGODB_URI: testMongoUri,
      JWT_SECRET: randomBytes(48).toString('base64url'),
      ADMIN_EMAIL: testAdminEmail,
      ADMIN_PASSWORD: testAdminPassword,
      ADMIN_NAME: 'Integration Admin',
      CLIENT_ORIGIN: apiBaseUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProcess.stdout.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });
  serverProcess.stderr.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });
  await waitForApi();
});

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    const exited = once(serverProcess, 'exit');
    serverProcess.kill();
    await Promise.race([exited, delay(5000)]);
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test('MEAN API validates requests and completes guest/admin reservation workflows', async () => {
  const health = await expectStatus('/api/health', 200);
  assert.equal(health.database, 'connected');

  await expectStatus('/api/auth/register', 400, {
    method: 'POST',
    body: { name: 7, email: testGuestEmail, password: testGuestPassword },
  });
  await expectStatus('/api/auth/login', 400, { method: 'POST', body: null });
  await expectStatus('/api/reservations', 401);

  const guest = await expectStatus('/api/auth/register', 201, {
    method: 'POST',
    body: { name: 'Integration Guest', email: testGuestEmail, password: testGuestPassword },
  });
  assert.equal(guest.user.role, 'user');
  assert.equal('password' in guest.user, false);

  const admin = await expectStatus('/api/auth/login', 200, {
    method: 'POST',
    body: { email: testAdminEmail, password: testAdminPassword },
  });
  const seedTables = await expectStatus('/api/tables', 200, { token: admin.token });
  assert.equal(seedTables.tables.length, 6);
  const seedMenu = await expectStatus('/api/menu', 200, { token: guest.token });
  assert.equal(seedMenu.items.length, 6);
  assert.ok(seedMenu.items.every((item) => item.imageUrl.startsWith('https://')));

  await expectStatus('/api/menu', 403, {
    method: 'POST',
    token: guest.token,
    body: { name: 'Unauthorized dish', category: 'Test', priceCents: 500, available: true },
  });
  const menuItem = await expectStatus('/api/menu', 201, {
    method: 'POST',
    token: admin.token,
    body: {
      name: 'Integration Special',
      description: 'A temporary test dish',
      category: 'Test',
      priceCents: 1250,
      imageUrl: 'https://images.example.test/dish.jpg',
      available: true,
    },
  });
  assert.equal(menuItem.item.imageUrl, 'https://images.example.test/dish.jpg');
  await expectStatus('/api/menu', 400, {
    method: 'POST',
    token: admin.token,
    body: {
      name: 'Invalid image dish',
      description: '',
      category: 'Test',
      priceCents: 500,
      imageUrl: 'http://images.example.test/dish.jpg',
      available: true,
    },
  });
  const order = await expectStatus('/api/orders', 201, {
    method: 'POST',
    token: guest.token,
    body: { items: [{ menuItem: menuItem.item._id, quantity: 2 }], notes: 'No onions' },
  });
  assert.equal(order.order.totalCents, 2500);
  assert.equal(order.order.items[0].name, 'Integration Special');
  await expectStatus(`/api/orders/${order.order._id}/status`, 403, {
    method: 'PATCH',
    token: guest.token,
    body: { status: 'accepted' },
  });
  const adminOrders = await expectStatus('/api/orders', 200, { token: admin.token });
  assert.equal(adminOrders.orders.length, 1);
  assert.equal(adminOrders.orders[0].user.name, 'Integration Guest');
  await expectStatus(`/api/orders/${order.order._id}/status`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { status: 'accepted' },
  });
  await expectStatus(`/api/orders/${order.order._id}/cancel`, 409, {
    method: 'PATCH',
    token: guest.token,
    body: {},
  });
  const cancelableOrder = await expectStatus('/api/orders', 201, {
    method: 'POST',
    token: guest.token,
    body: { items: [{ menuItem: seedMenu.items[0]._id, quantity: 1 }] },
  });
  const cancelledOrder = await expectStatus(`/api/orders/${cancelableOrder.order._id}/cancel`, 200, {
    method: 'PATCH',
    token: guest.token,
    body: {},
  });
  assert.equal(cancelledOrder.order.status, 'cancelled');
  await expectStatus(`/api/menu/${menuItem.item._id}`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { ...menuItem.item, available: false },
  });
  const availableMenu = await expectStatus('/api/menu', 200, { token: guest.token });
  assert.equal(availableMenu.items.some((item) => item._id === menuItem.item._id), false);
  await expectStatus('/api/orders', 409, {
    method: 'POST',
    token: guest.token,
    body: { items: [{ menuItem: menuItem.item._id, quantity: 1 }] },
  });
  await expectStatus(`/api/menu/${menuItem.item._id}`, 200, {
    method: 'DELETE',
    token: admin.token,
  });

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const reservationDate = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');
  const reservationInput = {
    name: 'Integration Guest',
    email: testGuestEmail,
    phone: '5550100100',
    guests: 2,
    date: reservationDate,
    time: '19:00',
    notes: '',
  };
  await expectStatus('/api/reservations', 400, {
    method: 'POST',
    token: guest.token,
    body: { ...reservationInput, time: '23:59' },
  });
  await expectStatus('/api/reservations', 400, {
    method: 'POST',
    token: guest.token,
    body: { ...reservationInput, phone: 'call me' },
  });

  const tableNumber = `T${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const table = await expectStatus('/api/tables', 201, {
    method: 'POST',
    token: admin.token,
    body: { number: tableNumber, seats: 2, section: 'Test only' },
  });
  const updatedTable = await expectStatus(`/api/tables/${table.table._id}`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { seats: 4, section: 'Updated test section' },
  });
  assert.equal(updatedTable.table.seats, 4);
  assert.equal(updatedTable.table.section, 'Updated test section');
  const secondTableNumber = `H${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const secondTable = await expectStatus('/api/tables', 201, {
    method: 'POST',
    token: admin.token,
    body: { number: secondTableNumber, seats: 2, section: 'Test only' },
  });

  const firstReservation = await expectStatus('/api/reservations', 201, {
    method: 'POST',
    token: guest.token,
    body: reservationInput,
  });
  const secondReservation = await expectStatus('/api/reservations', 201, {
    method: 'POST',
    token: guest.token,
    body: reservationInput,
  });
  assert.equal(firstReservation.assigned, true);
  assert.equal(secondReservation.assigned, true);
  assert.equal(firstReservation.reservation.table, '01');
  assert.equal(secondReservation.reservation.table, '02');
  await expectStatus(`/api/reservations/${firstReservation.reservation._id}/table`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { table: tableNumber },
  });
  await expectStatus(`/api/tables/${table.table._id}`, 409, {
    method: 'PATCH',
    token: admin.token,
    body: { number: `${tableNumber}X` },
  });
  await expectStatus(`/api/tables/${table.table._id}`, 409, {
    method: 'PATCH',
    token: admin.token,
    body: { seats: 1 },
  });
  await expectStatus(`/api/reservations/${secondReservation.reservation._id}/table`, 409, {
    method: 'PATCH',
    token: admin.token,
    body: { table: tableNumber },
  });
  await expectStatus(`/api/tables/${table.table._id}`, 409, {
    method: 'DELETE',
    token: admin.token,
  });

  const guestReservations = await expectStatus('/api/reservations', 200, { token: guest.token });
  const adminReservations = await expectStatus('/api/reservations', 200, { token: admin.token });
  assert.equal(guestReservations.reservations.length, 2);
  assert.equal(adminReservations.reservations.length, 2);
  await expectStatus('/api/customers', 403, { token: guest.token });
  const customers = await expectStatus('/api/customers', 200, { token: admin.token });
  const customer = customers.customers.find((item) => item.email === testGuestEmail);
  assert.equal(customer.name, 'Integration Guest');
  assert.equal(customer.phone, '5550100100');
  assert.equal(customer.reservationCount, 2);
  await expectStatus(`/api/customers/${customer.id}`, 403, {
    method: 'PATCH',
    token: guest.token,
    body: { name: 'Updated Guest', email: testGuestEmail, phone: '5550100101' },
  });
  await expectStatus(`/api/customers/${customer.id}`, 400, {
    method: 'PATCH',
    token: admin.token,
    body: { name: 'Updated Guest', email: testGuestEmail, phone: 'not a phone' },
  });
  await expectStatus(`/api/customers/${customer.id}`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { name: 'Updated Guest', email: testGuestEmail, phone: '5550100101' },
  });
  const updatedCustomers = await expectStatus('/api/customers', 200, { token: admin.token });
  const updatedCustomer = updatedCustomers.customers.find((item) => item.id === customer.id);
  assert.equal(updatedCustomer.name, 'Updated Guest');
  assert.equal(updatedCustomer.phone, '5550100101');
  const editedReservation = await expectStatus(`/api/reservations/${firstReservation.reservation._id}`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { name: 'Updated Booking Guest', phone: '5550100200', notes: 'Updated by admin' },
  });
  assert.equal(editedReservation.reservation.name, 'Updated Booking Guest');
  assert.equal(editedReservation.reservation.notes, 'Updated by admin');

  await expectStatus(`/api/reservations/${firstReservation.reservation._id}/status`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { status: 'confirmed' },
  });
  await expectStatus(`/api/reservations/${secondReservation.reservation._id}/status`, 200, {
    method: 'PATCH',
    token: admin.token,
    body: { status: 'completed' },
  });
  const cancelled = await expectStatus(`/api/reservations/${firstReservation.reservation._id}/cancel`, 200, {
    method: 'PATCH',
    token: guest.token,
    body: {},
  });
  assert.equal(cancelled.reservation.status, 'cancelled');

  await expectStatus(`/api/reservations/${firstReservation.reservation._id}`, 200, {
    method: 'DELETE',
    token: admin.token,
  });
  await expectStatus(`/api/reservations/${secondReservation.reservation._id}`, 200, {
    method: 'DELETE',
    token: admin.token,
  });
  await expectStatus(`/api/tables/${table.table._id}`, 200, {
    method: 'DELETE',
    token: admin.token,
  });

  const pastDate = new Date();
  pastDate.setDate(pastDate.getDate() - 1);
  const pastReservationDate = [
    pastDate.getFullYear(),
    String(pastDate.getMonth() + 1).padStart(2, '0'),
    String(pastDate.getDate()).padStart(2, '0'),
  ].join('-');
  const guestRecord = await User.findOne({ email: testGuestEmail });
  assert.ok(guestRecord);
  const pastReservation = await Reservation.create({
    ...reservationInput,
    date: pastReservationDate,
    table: secondTableNumber,
    status: 'confirmed',
    user: guestRecord._id,
  });
  await expectStatus(`/api/reservations/${pastReservation.id}/cancel`, 409, {
    method: 'PATCH',
    token: guest.token,
    body: {},
  });
  await expectStatus(`/api/tables/${secondTable.table._id}`, 200, {
    method: 'DELETE',
    token: admin.token,
  });
});
