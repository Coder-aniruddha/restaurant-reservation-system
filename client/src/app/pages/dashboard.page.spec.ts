import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from './dashboard.page';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';

describe('DashboardPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows all restaurant tables in the admin overview', async () => {
    const tables = Array.from({ length: 6 }, (_, index) => ({
      _id: `table-${index + 1}`,
      number: String(index + 1).padStart(2, '0'),
      seats: 2,
      section: 'Main dining',
      status: 'available' as const,
    }));
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 'admin-1', name: 'Admin', email: 'admin@example.test', role: 'admin' }) },
        },
        {
          provide: RestaurantService,
          useValue: {
            getReservations: vi.fn().mockResolvedValue([]),
            getTables: vi.fn().mockResolvedValue(tables),
          },
        },
        provideRouter([]),
      ],
    });

    const fixture = TestBed.createComponent(DashboardPage);
    await fixture.componentInstance.loadData();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.table-card')).toHaveLength(6);
  });

  it('provides previous, current and upcoming reservation history filters', () => {
    const today = new Date();
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const previous = new Date(today);
    previous.setDate(previous.getDate() - 1);
    const upcoming = new Date(today);
    upcoming.setDate(upcoming.getDate() + 1);

    const dateString = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 'admin-1', name: 'Admin', email: 'admin@example.test', role: 'admin' }) },
        },
        {
          provide: RestaurantService,
          useValue: {
            getReservations: vi.fn().mockResolvedValue([
              { _id: 'previous', name: 'Previous Guest', email: 'previous@test', phone: '5550100100', guests: 2, date: dateString(previous), time: '19:00', table: '01', status: 'completed', notes: '' },
              { _id: 'upcoming', name: 'Upcoming Guest', email: 'upcoming@test', phone: '5550100101', guests: 2, date: dateString(upcoming), time: '19:00', table: '02', status: 'confirmed', notes: '' },
              { _id: 'today', name: 'Today Guest', email: 'today@test', phone: '5550100102', guests: 2, date: todayString, time: '21:30', table: '03', status: 'confirmed', notes: '' },
            ]),
            getTables: vi.fn().mockResolvedValue([]),
          },
        },
        provideRouter([]),
      ],
    });

    const fixture = TestBed.createComponent(DashboardPage);
    const component = fixture.componentInstance;

    component.reservations.set([
      { _id: 'previous', name: 'Previous Guest', email: 'previous@test', phone: '5550100100', guests: 2, date: dateString(previous), time: '19:00', table: '01', status: 'completed', notes: '' },
      { _id: 'upcoming', name: 'Upcoming Guest', email: 'upcoming@test', phone: '5550100101', guests: 2, date: dateString(upcoming), time: '19:00', table: '02', status: 'confirmed', notes: '' },
      { _id: 'today', name: 'Today Guest', email: 'today@test', phone: '5550100102', guests: 2, date: todayString, time: '21:30', table: '03', status: 'confirmed', notes: '' },
    ]);

    expect(component.previousReservations().map((item) => item._id)).toContain('previous');
    expect(component.upcomingReservations().map((item) => item._id)).toContain('upcoming');
  });
});
