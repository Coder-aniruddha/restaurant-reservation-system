export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export interface Reservation {
  _id: string;
  name: string;
  email: string;
  phone: string;
  guests: number;
  date: string;
  time: string;
  table: string;
  status: 'pending' | 'confirmed' | 'seated' | 'completed' | 'cancelled';
  notes: string;
}

export interface RestaurantTable {
  _id: string;
  number: string;
  seats: number;
  section: string;
  status: 'available' | 'occupied' | 'reserved';
}

export interface ReservationInput {
  name: string;
  email: string;
  phone: string;
  guests: number;
  date: string;
  time: string;
  notes: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinedAt: string;
  reservationCount: number;
  lastReservationAt: string | null;
}

export interface MenuItem {
  _id: string;
  name: string;
  description: string;
  category: string;
  priceCents: number;
  imageUrl: string;
  available: boolean;
}

export interface MenuItemInput {
  name: string;
  description: string;
  category: string;
  priceCents: number;
  imageUrl: string;
  available: boolean;
}

export type OrderStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface RestaurantOrder {
  _id: string;
  user: string | { name: string; email: string };
  items: Array<{ menuItem: string; name: string; priceCents: number; quantity: number }>;
  totalCents: number;
  notes: string;
  status: OrderStatus;
  createdAt: string;
  paymentStatus?: 'pending' | 'paid' | 'failed' | 'refunded';
  stripeSessionId?: string;
}

export interface OrderInput {
  items: Array<{ menuItem: string; quantity: number }>;
  notes: string;
}
