import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { Reservation, RestaurantTable } from '../models';
import { RestaurantService } from '../services/restaurant.service';
import { localDateString } from './date-format';

@Component({
  selector: 'app-reservation-list',
  template: `
    @if (reservations.length === 0) {
      <div class="empty-state"><span class="empty-icon">▦</span><strong>No reservations yet</strong><span>When someone books a table, it will appear here.</span></div>
    } @else {
      <div class="reservation-list">
        @for (item of reservations; track item._id) {
          <article class="reservation-row">
            <div class="date-tile"><strong>{{ day(item.date) }}</strong><span>{{ month(item.date) }}</span></div>
            <div class="reservation-main">
              <div class="reservation-title"><strong>{{ item.name }}</strong><span class="status-pill" [class]="'status-pill status-' + item.status">{{ item.status }}</span></div>
              <div class="reservation-details"><span>▦ {{ prettyDate(item.date) }}</span><span>◷ {{ item.time }}</span><span>♧ {{ item.guests }} guests</span></div>
              @if (admin) {
                <div class="reservation-contact">{{ item.email }} · {{ item.phone }}</div>
              }
              @if (item.notes) {
                <div class="reservation-contact">“{{ item.notes }}”</div>
              }
              @if (item.table) { <div class="reservation-contact">Table {{ item.table }}</div> }
            </div>
            @if (admin) {
              @if (canEdit(item)) { <button class="text-button" type="button" (click)="editRequested.emit(item)">Edit</button> }
              <div class="reservation-actions">
                <select [value]="item.status" [attr.aria-label]="'Update ' + item.name + ' reservation'" (change)="changeStatus(item._id, $event)">
                  @for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }
                </select>
                <select [value]="item.table" [attr.aria-label]="'Assign a table to ' + item.name" (change)="changeTable(item._id, $event)">
                  <option value="">Unassigned</option>
                  @for (table of tables; track table._id) {
                    @if (table.seats >= item.guests) { <option [value]="table.number">Table {{ table.number }}</option> }
                  }
                </select>
                <button class="text-button delete-button" type="button" (click)="removed.emit(item._id)">Remove</button>
              </div>
            }
            @if (allowCancel && canCancel(item)) {
              <button class="text-button delete-button" type="button" (click)="cancelRequested.emit(item._id)">Cancel</button>
            }
            @if (allowCancel) {
              <button class="text-button" type="button" (click)="downloadCalendar(item._id)">Add to calendar</button>
            }
          </article>
        }
      </div>
    }
  `,
})
export class ReservationListComponent {
  private readonly restaurant = inject(RestaurantService);
  @Input() reservations: Reservation[] = [];
  @Input() admin = false;
  @Input() allowCancel = false;
  @Input() tables: RestaurantTable[] = [];
  @Output() statusChanged = new EventEmitter<{ id: string; status: Reservation['status'] }>();
  @Output() tableAssigned = new EventEmitter<{ id: string; table: string }>();
  @Output() removed = new EventEmitter<string>();
  @Output() cancelRequested = new EventEmitter<string>();
  @Output() editRequested = new EventEmitter<Reservation>();
  readonly statuses: Reservation['status'][] = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];

  day(date: string): string {
    return new Date(`${date}T12:00:00`).getDate().toString();
  }

  month(date: string): string {
    return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  }

  changeStatus(id: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const status = this.statuses.find((candidate) => candidate === value);
    if (status) this.statusChanged.emit({ id, status });
  }

  changeTable(id: string, event: Event): void {
    this.tableAssigned.emit({ id, table: (event.target as HTMLSelectElement).value });
  }

  prettyDate(date: string): string {
    return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  async downloadCalendar(id: string): Promise<void> {
    const blob = await this.restaurant.downloadReservationCalendar(id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `terracotta-reservation-${id}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  }

  canCancel(reservation: Reservation): boolean {
    if (!['pending', 'confirmed'].includes(reservation.status) || reservation.date < localDateString()) {
      return false;
    }
    if (reservation.date > localDateString()) return true;
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return reservation.time > currentTime;
  }

  canEdit(reservation: Reservation): boolean {
    if (!['pending', 'confirmed'].includes(reservation.status) || reservation.date < localDateString()) return false;
    if (reservation.date > localDateString()) return true;
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return reservation.time > currentTime;
  }
}
