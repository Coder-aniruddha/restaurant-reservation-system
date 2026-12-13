import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RestaurantTable } from '../models';

@Component({
  selector: 'app-table-floor',
  template: `
    @if (tables.length === 0) {
      <div class="empty-state"><span class="empty-icon">♧</span><strong>No tables added</strong><span>Use “Add table” to set up your dining room.</span></div>
    } @else {
      <div class="floor-grid">
        @for (table of tables; track table._id) {
          <article class="table-card">
            <img class="table-card-photo" [src]="tablePhoto" [alt]="'Dining table in ' + table.section" loading="lazy" />
            <div class="table-card-top"><span class="table-icon">♧</span><span class="status-pill" [class]="'status-pill status-' + table.status">{{ table.status }}</span></div>
            <strong class="table-number">Table {{ table.number }}</strong>
            <span class="table-section">{{ table.section }}</span>
            <div class="table-card-footer">
              <span>♧ {{ table.seats }} seats</span>
              @if (admin) {
                <div class="table-controls">
                  <button class="text-button" type="button" (click)="editRequested.emit(table)">Edit</button>
                  <select [value]="table.status" [attr.aria-label]="'Update table ' + table.number + ' status'" (change)="changeStatus(table._id, $event)">
                    @for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }
                  </select>
                  <button class="table-remove" type="button" [attr.aria-label]="'Remove table ' + table.number" (click)="removed.emit(table._id)">×</button>
                </div>
              }
            </div>
          </article>
        }
      </div>
    }
  `,
})
export class TableFloorComponent {
  @Input() tables: RestaurantTable[] = [];
  @Input() admin = false;
  readonly tablePhoto = 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80';
  @Output() statusChanged = new EventEmitter<{ id: string; status: RestaurantTable['status'] }>();
  @Output() removed = new EventEmitter<string>();
  @Output() editRequested = new EventEmitter<RestaurantTable>();
  readonly statuses: RestaurantTable['status'][] = ['available', 'reserved', 'occupied'];

  changeStatus(id: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const status = this.statuses.find((candidate) => candidate === value);
    if (status) this.statusChanged.emit({ id, status });
  }
}
