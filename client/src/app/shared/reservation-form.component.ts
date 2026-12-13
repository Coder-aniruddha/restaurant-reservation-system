import { Component, EventEmitter, Output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RestaurantService } from '../services/restaurant.service';
import { localDateString } from './date-format';
import { errorMessage } from './error-message';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-reservation-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="reservation-form" [formGroup]="form" (ngSubmit)="submit()">
      <div class="form-grid">
        <label>Your name<input formControlName="name" maxlength="80" placeholder="Alex Morgan" /></label>
        <label>Email address<input formControlName="email" type="email" maxlength="254" placeholder="alex@email.com" /></label>
        <label>Phone number<input formControlName="phone" type="tel" maxlength="40" placeholder="+1 (555) 000-0000" /></label>
        <label>Number of guests<select formControlName="guests">@for (count of guestOptions; track count) { <option [ngValue]="count">{{ count }} {{ count === 1 ? 'guest' : 'guests' }}</option> }</select></label>
        <label>Date<input formControlName="date" type="date" [min]="today" /></label>
        <label>Time<select formControlName="time">@for (time of availableTimes(); track time) { <option [value]="time">{{ time }}</option> }</select></label>
        <label class="full-width">A note for our team <span class="optional">(optional)</span><textarea formControlName="notes" maxlength="500" placeholder="Allergies, a special occasion, or anything else we should know..." rows="3"></textarea></label>
      </div>
      @if (availableTimes().length === 0) { <div class="form-error" role="status">No dinner times remain today. Please choose another date.</div> }
      @if (attempted() && form.invalid) { <div class="form-error" role="alert">Complete the required details and check the values.</div> }
      @if (error()) { <div class="form-error" role="alert">{{ error() }}</div> }
      <button class="button button-primary submit-button" type="submit" [disabled]="saving() || availableTimes().length === 0">{{ saving() ? 'Booking your table…' : 'Request a table' }}</button>
    </form>
  `,
})
export class ReservationFormComponent {
  @Output() created = new EventEmitter<boolean>();
  readonly today = localDateString();
  readonly guestOptions = Array.from({ length: 20 }, (_, index) => index + 1);
  readonly times = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'];
  readonly saving = signal(false);
  readonly attempted = signal(false);
  readonly error = signal('');
  readonly form: FormGroup;

  constructor(
    private readonly restaurant: RestaurantService,
    auth: AuthService,
  ) {
    const user = auth.currentUser();
    this.form = new FormGroup({
      name: new FormControl(user?.name || '', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
      email: new FormControl(user?.email || '', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
      phone: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40), Validators.pattern(/^(?=(?:.*\d){7,15}$)\+?[0-9\s().-]{7,40}$/)] }),
      guests: new FormControl(2, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(20)] }),
      date: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
      time: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    });
    const availableTimes = this.timesForDate(this.today);
    this.form.controls['time'].setValue(availableTimes.includes('19:00') ? '19:00' : availableTimes[0] ?? '');
    this.form.controls['date'].valueChanges.subscribe((date) => {
      const options = this.timesForDate(date);
      if (!options.includes(this.form.controls['time'].value)) {
        this.form.controls['time'].setValue(options[0] ?? '');
      }
    });
  }

  availableTimes(): string[] {
    return this.timesForDate(this.form.controls['date'].value);
  }

  private timesForDate(date: string): string[] {
    if (date !== this.today) return this.times;
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return this.times.filter((time) => time > currentTime);
  }

  async submit(): Promise<void> {
    this.attempted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const { assigned } = await this.restaurant.createReservation(this.form.getRawValue());
      this.form.patchValue({ phone: '', notes: '' });
      this.created.emit(assigned);
    } catch (error) {
      this.error.set(errorMessage(error, 'The reservation could not be saved.'));
    } finally {
      this.saving.set(false);
    }
  }
}
