import { Reservation, RestaurantOrder } from '../models';

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csvDocument(rows: Array<Array<string | number>>): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

export function reservationsCsv(reservations: Reservation[]): string {
  return csvDocument([
    ['Date', 'Time', 'Guest', 'Email', 'Phone', 'Guests', 'Status', 'Table', 'Notes'],
    ...reservations.map((item) => [
      item.date,
      item.time,
      item.name,
      item.email,
      item.phone,
      item.guests,
      item.status,
      item.table,
      item.notes,
    ]),
  ]);
}

export function ordersCsv(orders: RestaurantOrder[]): string {
  return csvDocument([
    ['Order ID', 'Date', 'Customer', 'Email', 'Items', 'Total', 'Status', 'Notes'],
    ...orders.map((order) => {
      const customer = typeof order.user === 'string' ? { name: '', email: '' } : order.user;
      const items = order.items.map((item) => `${item.quantity} x ${item.name}`).join('; ');
      return [
        order._id,
        order.createdAt,
        customer.name,
        customer.email,
        items,
        (order.totalCents / 100).toFixed(2),
        order.status,
        order.notes,
      ];
    }),
  ]);
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
