import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Reservation } from '../models';
import { RestaurantService } from '../services/restaurant.service';
import { errorMessage } from './error-message';
import { localDateString } from './date-format';

@Component({
  selector: 'app-reservation-edit',
  imports: [ReactiveFormsModule],
  template: `
    <form class="reservation-form edit-reservation-form" [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        <label>Customer name<input formControlName="name" maxlength="80" /></label>
        <label>Email address<input formControlName="email" type="email" maxlength="254" /></label>
        <label>Phone number<input formControlName="phone" type="tel" maxlength="40" /></label>
        <label>Guests<input formControlName="guests" type="number" min="1" max="20" /></label>
        <label>Date<input formControlName="date" type="date" [min]="today" /></label>
        <label>Time<select formControlName="time">@for (time of times; track time) { <option [value]="time">{{ time }}</option> }</select></label>
        <label class="full-width">Notes<textarea formControlName="notes" maxlength="500" rows="2"></textarea></label>
      </div>
      @if (attempted() && form.invalid) { <div class="form-error" role="alert">Check the customer details and reservation date, time, and guest count.</div> }
      @if (error()) { <div class="form-error" role="alert">{{ error() }}</div> }
      <div class="edit-actions">
        <button class="button button-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save changes' }}</button>
        <button class="text-button" type="button" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
})
export class ReservationEditComponent {
  @Input({ required: true }) reservation!: Reservation;
  @Output() saved = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();
  readonly today = localDateString();
  readonly times = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'];
  readonly saving = signal(false);
  readonly attempted = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40), Validators.pattern(/^(?=(?:.*\d){7,15}$)\+?[0-9\s().-]{7,40}$/)] }),
    guests: new FormControl(2, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(20)] }),
    date: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    time: new FormControl('19:00', { nonNullable: true, validators: [Validators.required] }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
  });

  constructor(private readonly restaurant: RestaurantService) {}

  ngOnInit(): void {
    this.form.patchValue({
      name: this.reservation.name,
      email: this.reservation.email,
      phone: this.reservation.phone,
      guests: this.reservation.guests,
      date: this.reservation.date,
      time: this.reservation.time,
      notes: this.reservation.notes,
    });
  }

  async save(): Promise<void> {
    this.attempted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.restaurant.updateReservationDetails(this.reservation._id, this.form.getRawValue());
      this.saved.emit();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to save reservation changes.'));
    } finally {
      this.saving.set(false);
    }
  }
}
