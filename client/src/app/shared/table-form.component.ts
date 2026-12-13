import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RestaurantTable } from '../models';
import { RestaurantService } from '../services/restaurant.service';
import { errorMessage } from './error-message';

@Component({
  selector: 'app-table-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="table-form" [formGroup]="form" (ngSubmit)="submit()">
      <label>Table number<input formControlName="number" maxlength="12" placeholder="07" /></label>
      <label>Seats<input formControlName="seats" type="number" min="1" max="20" /></label>
      <label>Section<input formControlName="section" maxlength="40" placeholder="Garden" /></label>
      @if (attempted() && form.invalid) { <div class="form-error full-width" role="alert">Enter a table number, seat count from 1 to 20, and section.</div> }
      @if (error()) { <div class="form-error full-width" role="alert">{{ error() }}</div> }
      <div class="table-form-actions">
        <button class="button button-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : table ? 'Save changes' : 'Add table' }}</button>
        <button class="text-button" type="button" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
})
export class TableFormComponent {
  @Input() table: RestaurantTable | null = null;
  @Output() created = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();
  readonly saving = signal(false);
  readonly attempted = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup({
    number: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(12)] }),
    seats: new FormControl(2, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(20)] }),
    section: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
  });

  constructor(private readonly restaurant: RestaurantService) {}

  ngOnInit(): void {
    if (this.table) {
      this.form.setValue({
        number: this.table.number,
        seats: this.table.seats,
        section: this.table.section,
      });
    }
  }

  async submit(): Promise<void> {
    this.attempted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    try {
      if (this.table) {
        await this.restaurant.updateTableDetails(this.table._id, this.form.getRawValue());
      } else {
        await this.restaurant.createTable(this.form.getRawValue());
      }
      this.created.emit();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to add table.'));
    } finally {
      this.saving.set(false);
    }
  }
}
