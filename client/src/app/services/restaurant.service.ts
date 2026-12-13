import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Customer, MenuItem, MenuItemInput, OrderInput, OrderStatus, Reservation, ReservationInput, RestaurantOrder, RestaurantTable } from '../models';

@Injectable({ providedIn: 'root' })
export class RestaurantService {
  constructor(private readonly http: HttpClient) {}

  getReservations(): Promise<Reservation[]> {
    return firstValueFrom(this.http.get<{ reservations: Reservation[] }>('/api/reservations'))
      .then((response) => response.reservations);
  }

  getTables(): Promise<RestaurantTable[]> {
    return firstValueFrom(this.http.get<{ tables: RestaurantTable[] }>('/api/tables'))
      .then((response) => response.tables);
  }

  createReservation(reservation: ReservationInput): Promise<{ assigned: boolean }> {
    return firstValueFrom(this.http.post<{ assigned: boolean }>('/api/reservations', reservation))
      .then((response) => ({ assigned: response.assigned }));
  }

  updateReservationDetails(id: string, reservation: ReservationInput): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/reservations/${id}`, reservation)).then(() => undefined);
  }

  getCustomers(): Promise<Customer[]> {
    return firstValueFrom(this.http.get<{ customers: Customer[] }>('/api/customers'))
      .then((response) => response.customers);
  }

  updateCustomer(id: string, customer: Pick<Customer, 'name' | 'email' | 'phone'>): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/customers/${id}`, customer)).then(() => undefined);
  }

  cancelReservation(id: string): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/reservations/${id}/cancel`, {})).then(() => undefined);
  }

  downloadReservationCalendar(id: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`/api/reservations/${id}/calendar`, { responseType: 'blob' }));
  }

  createOrderCheckout(id: string): Promise<string> {
    return firstValueFrom(this.http.post<{ url: string }>(`/api/payments/orders/${id}/checkout`, {}))
      .then((response) => response.url);
  }

  updateReservation(id: string, status: Reservation['status']): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/reservations/${id}/status`, { status })).then(() => undefined);
  }

  assignReservationTable(id: string, table: string): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/reservations/${id}/table`, { table })).then(() => undefined);
  }

  deleteReservation(id: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/reservations/${id}`)).then(() => undefined);
  }

  updateTable(id: string, status: RestaurantTable['status']): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/tables/${id}`, { status })).then(() => undefined);
  }

  updateTableDetails(id: string, table: { number: string; seats: number; section: string }): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/tables/${id}`, table)).then(() => undefined);
  }

  createTable(table: { number: string; seats: number; section: string }): Promise<void> {
    return firstValueFrom(this.http.post('/api/tables', table)).then(() => undefined);
  }

  deleteTable(id: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/tables/${id}`)).then(() => undefined);
  }

  getMenu(): Promise<MenuItem[]> {
    return firstValueFrom(this.http.get<{ items: MenuItem[] }>('/api/menu'))
      .then((response) => response.items);
  }

  createMenuItem(item: MenuItemInput): Promise<void> {
    return firstValueFrom(this.http.post('/api/menu', item)).then(() => undefined);
  }

  updateMenuItem(id: string, item: MenuItemInput): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/menu/${id}`, item)).then(() => undefined);
  }

  deleteMenuItem(id: string): Promise<void> {
    return firstValueFrom(this.http.delete(`/api/menu/${id}`)).then(() => undefined);
  }

  getOrders(): Promise<RestaurantOrder[]> {
    return firstValueFrom(this.http.get<{ orders: RestaurantOrder[] }>('/api/orders'))
      .then((response) => response.orders);
  }

  createOrder(order: OrderInput): Promise<void> {
    return firstValueFrom(this.http.post('/api/orders', order)).then(() => undefined);
  }

  updateOrderStatus(id: string, status: OrderStatus): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/orders/${id}/status`, { status })).then(() => undefined);
  }

  cancelOrder(id: string): Promise<void> {
    return firstValueFrom(this.http.patch(`/api/orders/${id}/cancel`, {})).then(() => undefined);
  }
}
