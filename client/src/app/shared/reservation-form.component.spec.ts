import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';
import { ReservationFormComponent } from './reservation-form.component';

describe('ReservationFormComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  function createComponent(hour: number, minute = 0) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, hour, minute));
    const createReservation = vi.fn().mockResolvedValue({ assigned: true });
    TestBed.configureTestingModule({
      imports: [ReservationFormComponent],
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'guest-1', name: 'Guest', email: 'guest@example.test', role: 'user' }) } },
        { provide: RestaurantService, useValue: { createReservation } },
      ],
    });
    const fixture = TestBed.createComponent(ReservationFormComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, createReservation, fixture };
  }

  it('only offers future times today and resets a stale choice when switching back to today', () => {
    const { component } = createComponent(18, 30);

    expect(component.availableTimes()).toEqual(['19:00', '19:30', '20:00', '20:30', '21:00']);
    expect(component.form.controls['time'].value).toBe('19:00');

    component.form.controls['date'].setValue('2026-12-10');
    component.form.controls['time'].setValue('17:00');
    component.form.controls['date'].setValue('2026-12-09');

    expect(component.form.controls['time'].value).toBe('19:00');
  });

  it('disables submission when no dinner times remain today', () => {
    const { component, fixture } = createComponent(21);

    expect(component.availableTimes()).toEqual([]);
    expect(component.form.controls['time'].value).toBe('');
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
  });

  it('submits a valid reservation and emits the created event', async () => {
    const { component, createReservation } = createComponent(18, 30);
    const created = vi.fn();
    component.created.subscribe(created);
    component.form.patchValue({ phone: '5550100100', date: '2026-12-10', time: '19:00' });

    await component.submit();

    expect(createReservation).toHaveBeenCalledOnce();
    expect(createReservation).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Guest',
      email: 'guest@example.test',
      phone: '5550100100',
      date: '2026-12-10',
      time: '19:00',
    }));
    expect(created).toHaveBeenCalledOnce();
    expect(created).toHaveBeenCalledWith(true);
  });
});
