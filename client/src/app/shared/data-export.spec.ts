import { expect, it } from 'vitest';
import { ordersCsv, reservationsCsv } from './data-export';

it('escapes reservation details in CSV cells', () => {
  const csv = reservationsCsv([{
    _id: 'reservation-1',
    name: 'Sam "Sunny", Guest',
    email: 'sam@example.test',
    phone: '555-0100',
    guests: 2,
    date: '2026-12-10',
    time: '19:00',
    table: '',
    status: 'pending',
    notes: 'Window seat,\nplease',
  }]);

  expect(csv).toContain('"Sam ""Sunny"", Guest"');
  expect(csv).toContain('"Window seat,\nplease"');
});

it('exports order items and decimal totals without losing cents', () => {
  const csv = ordersCsv([{
    _id: 'order-1',
    user: { name: 'Alex Guest', email: 'alex@example.test' },
    items: [{ menuItem: 'dish-1', name: 'Olive Oil Cake', priceCents: 1000, quantity: 2 }],
    totalCents: 2001,
    notes: '',
    status: 'pending',
    createdAt: '2026-12-09T12:00:00.000Z',
  }]);

  expect(csv).toContain('2 x Olive Oil Cake');
  expect(csv).toContain(',20.01,pending,');
});
