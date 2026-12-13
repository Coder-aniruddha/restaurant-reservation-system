import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Reservation, RestaurantTable } from '../models';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';
import { ReservationFormComponent } from '../shared/reservation-form.component';
import { ReservationListComponent } from '../shared/reservation-list.component';
import { SidebarComponent } from '../shared/sidebar.component';
import { TableFormComponent } from '../shared/table-form.component';
import { TableFloorComponent } from '../shared/table-floor.component';
import { ReservationEditComponent } from '../shared/reservation-edit.component';
import { localDateString } from '../shared/date-format';
import { errorMessage } from '../shared/error-message';
import { downloadCsv, reservationsCsv } from '../shared/data-export';

type DashboardTab = 'overview' | 'reservations' | 'tables';

@Component({
  selector: 'app-dashboard-page',
  imports: [SidebarComponent, ReservationFormComponent, ReservationListComponent, TableFormComponent, TableFloorComponent, ReservationEditComponent],
  template: `
    <div class="app-shell">
      <app-sidebar [user]="user()!" [customerView]="customerView()" (signedOut)="signOut()" />
      <main class="main-content">
        <header class="topbar"><div class="breadcrumb">TERRACOTTA <span>/</span> {{ customerView() ? 'MY ACCOUNT' : 'DINING ROOM' }}</div><div class="date-chip">▦ {{ todayLabel() }}</div></header>
        <div class="content-wrap">
          <div class="page-heading">
            <div>
              <span class="eyebrow">@if (!customerView()) { <span class="heading-dot"></span> } {{ customerView() ? 'YOUR LITTLE CORNER' : todayLabel().toUpperCase() }}</span>
              <h1>{{ customerView() ? 'Your table, your plans.' : (activeTab() === 'reservations' ? 'Reservations' : activeTab() === 'tables' ? 'The dining room.' : 'A lovely day to host.') }}</h1>
              <p>{{ customerView() ? 'Keep track of your upcoming meals and book something lovely.' : 'A little overview of what’s happening at your table.' }}</p>
            </div>
            @if (customerView()) { <button class="button button-primary" type="button" (click)="showBooking.update((value) => !value)">＋ Book a table</button> }
          </div>

          @if (success()) { <div class="form-success page-success" role="status">{{ success() }}</div> }
          @if (error()) { <div class="form-error page-error" role="alert">{{ error() }}</div> }
          @if (customerView() && showBooking()) {
            <section class="panel booking-panel"><div class="section-heading"><div><span class="eyebrow">SAVE YOURSELF A SEAT</span><h2>Make a reservation</h2></div><button class="text-button" type="button" (click)="showBooking.set(false)">Close</button></div><app-reservation-form (created)="reservationCreated($event)" /></section>
          }

          @if (admin() && activeTab() === 'overview') {
            <div class="stats-grid">
              <article class="stat-card"><div class="stat-label">TOTAL RESERVATIONS<span class="stat-icon">▦</span></div><div class="stat-value">{{ reservations().length.toString().padStart(2, '0') }}<span> bookings</span></div><div class="stat-foot"><span class="stat-accent">{{ upcomingReservations().length }} upcoming</span> reservations on the books</div></article>
              <article class="stat-card"><div class="stat-label">TODAY’S BOOKINGS<span class="stat-icon">▦</span></div><div class="stat-value">{{ todayReservations().length.toString().padStart(2, '0') }}<span> reservations</span></div><div class="stat-foot"><span class="stat-accent">{{ guestCount(todayReservations()) }} guests</span> joining us today</div></article>
              <article class="stat-card"><div class="stat-label">TABLES AVAILABLE<span class="stat-icon">♧</span></div><div class="stat-value">{{ availableTables().toString().padStart(2, '0') }}<span> of {{ tables().length }} tables</span></div><div class="stat-foot"><span class="stat-accent">{{ occupiedTables() }} occupied</span> right now</div></article>
              <article class="stat-card"><div class="stat-label">UPCOMING GUESTS<span class="stat-icon">♙</span></div><div class="stat-value">{{ guestCount(upcomingReservations()).toString().padStart(2, '0') }}<span> guests</span></div><div class="stat-foot"><span class="stat-accent">{{ upcomingReservations().length }} reservations</span> on the books</div></article>
            </div>
            <div class="dashboard-grid">
              <section class="panel"><div class="section-heading"><div><span class="eyebrow">THE LATEST</span><h2>Today’s reservations</h2></div><button class="text-button" type="button" (click)="openReservations()">See all →</button></div>
                @if (loading()) { <div class="loading-inline">Gathering your reservations…</div> } @else { <app-reservation-list [reservations]="todayReservations()" [tables]="tables()" [admin]="true" (statusChanged)="updateReservation($event.id, $event.status)" (tableAssigned)="assignTable($event.id, $event.table)" (removed)="removeReservation($event)" (editRequested)="editReservation($event)" /> }
              </section>
              <section class="panel floor-panel"><div class="section-heading"><div><span class="eyebrow">AT A GLANCE</span><h2>Table layout</h2></div><button class="text-button" type="button" (click)="activeTab.set('tables')">View floor →</button></div>
                @if (loading()) { <div class="loading-inline">Setting the tables…</div> } @else { <app-table-floor [tables]="tables()" /> }
              </section>
            </div>
          }

          @if (admin() && activeTab() === 'tables') {
            <section class="panel"><div class="section-heading"><div><span class="eyebrow">THE DINING ROOM</span><h2>Table layout</h2></div><button class="button button-primary" type="button" (click)="openTableForm()">＋ Add table</button></div>
              @if (showTableForm()) { <app-table-form [table]="editingTable()" (created)="tableSaved()" (cancelled)="closeTableForm()" /> }
              <div class="table-legend"><span><i class="legend-available"></i>Available</span><span><i class="legend-reserved"></i>Reserved</span><span><i class="legend-occupied"></i>Occupied</span></div>
              @if (loading()) { <div class="loading-inline">Setting the tables…</div> } @else { <app-table-floor [tables]="tables()" [admin]="true" (statusChanged)="updateTable($event.id, $event.status)" (removed)="removeTable($event)" (editRequested)="editTable($event)" /> }
            </section>
          }

          @if (activeTab() === 'reservations') {
            <section class="panel reservations-panel"><div class="section-heading"><div><span class="eyebrow">{{ customerView() ? 'YOUR PLANS' : 'GUEST BOOK' }}</span><h2>{{ customerView() ? 'All your reservations' : 'All reservations' }}</h2></div><div class="reservation-heading-actions"><span class="result-count">{{ filteredReservations().length }} of {{ reservations().length }}</span>@if (admin()) { <button class="text-button" type="button" (click)="exportReservations()">Export CSV</button> }</div></div>
              @if (admin()) {
                <div class="reservation-filters">
                  <input type="search" placeholder="Search customer or table" aria-label="Search reservations" [value]="searchQuery()" (input)="setSearchQuery($event)" />
                  <input type="date" aria-label="Filter by date" [value]="filterDate()" (change)="setFilterDate($event)" />
                  <select aria-label="Filter by status" [value]="filterStatus()" (change)="setFilterStatus($event)"><option value="">All statuses</option>@for (status of reservationStatuses; track status) { <option [value]="status">{{ status }}</option> }</select>
                  <select aria-label="Filter by table" [value]="filterTable()" (change)="setFilterTable($event)"><option value="">All tables</option>@for (table of tables(); track table._id) { <option [value]="table.number">Table {{ table.number }}</option> }</select>
                </div>
              }
              <div class="history-tabs" aria-label="Reservation history">
                <button type="button" [class.active]="historyFilter() === 'all'" (click)="historyFilter.set('all')">All <span>{{ reservations().length }}</span></button>
                <button type="button" [class.active]="historyFilter() === 'previous'" (click)="historyFilter.set('previous')">Previous <span>{{ previousReservations().length }}</span></button>
                <button type="button" [class.active]="historyFilter() === 'current'" (click)="historyFilter.set('current')">Current <span>{{ currentReservations().length }}</span></button>
                <button type="button" [class.active]="historyFilter() === 'upcoming'" (click)="historyFilter.set('upcoming')">Upcoming <span>{{ upcomingReservations().length }}</span></button>
              </div>
              @if (editingReservation(); as editing) {
                <div class="edit-reservation-panel"><div class="section-heading"><div><span class="eyebrow">UPDATE BOOKING</span><h2>{{ editing.name }}</h2></div><button class="text-button" type="button" (click)="editingReservation.set(null)">Close</button></div><app-reservation-edit [reservation]="editing" (saved)="reservationUpdated()" (cancelled)="editingReservation.set(null)" /></div>
              }
              @if (loading()) { <div class="loading-inline">Gathering your reservations…</div> } @else { <app-reservation-list [reservations]="filteredReservations()" [tables]="tables()" [admin]="admin()" [allowCancel]="customerView()" (statusChanged)="updateReservation($event.id, $event.status)" (tableAssigned)="assignTable($event.id, $event.table)" (removed)="removeReservation($event)" (cancelRequested)="cancelReservation($event)" (editRequested)="editReservation($event)" /> }
            </section>
          }

          @if (admin()) { <div class="dashboard-note"><span class="note-icon">✳</span><span><strong>Good things take time.</strong> Great hospitality takes a little planning.</span><span class="note-right">TERRACOTTA · EST. 2018</span></div> }
        </div>
        <footer class="app-footer">Made with care, served with a little extra.</footer>
      </main>
    </div>
  `,
})
export class DashboardPage implements OnDestroy {
  private readonly auth = inject(AuthService);
  readonly user = this.auth.currentUser;
  readonly customerView = signal(false);
  readonly admin = computed(() => this.user()?.role === 'admin' && !this.customerView());
  readonly activeTab = signal<DashboardTab>('overview');
  readonly reservations = signal<Reservation[]>([]);
  readonly editingReservation = signal<Reservation | null>(null);
  readonly tables = signal<RestaurantTable[]>([]);
  readonly editingTable = signal<RestaurantTable | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly searchQuery = signal('');
  readonly filterDate = signal('');
  readonly filterTable = signal('');
  readonly filterStatus = signal('');
  readonly historyFilter = signal<'all' | 'previous' | 'current' | 'upcoming'>('all');
  readonly reservationStatuses: Reservation['status'][] = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];
  readonly showBooking = signal(false);
  readonly showTableForm = signal(false);
  readonly today = localDateString();
  private readonly refreshTimer: ReturnType<typeof setInterval>;
  readonly todayLabel = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  readonly todayReservations = computed(() => this.reservations().filter(
    (item) => item.date === this.today && item.status !== 'cancelled',
  ));
  readonly upcomingReservations = computed(() => this.reservations().filter(
    (item) => (item.date > this.today || (item.date === this.today && item.time > this.currentTime()))
      && ['pending', 'confirmed'].includes(item.status),
  ));
  readonly previousReservations = computed(() => this.reservations().filter((item) =>
    item.date < this.today
    || (item.date === this.today && item.time <= this.currentTime())
    || item.status === 'completed'
  ));
  readonly currentReservations = computed(() => this.reservations().filter((item) =>
    item.date === this.today
    && item.time > this.currentTime()
    && ['pending', 'confirmed', 'seated'].includes(item.status)
  ));
  readonly filteredReservations = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    return this.reservations().filter((item) => {
      const matchesQuery = !query || [item.name, item.email, item.phone, item.table].some((value) => value.toLowerCase().includes(query));
      const matchesHistory =
        this.historyFilter() === 'all'
        || (this.historyFilter() === 'previous' && this.previousReservations().some((reservation) => reservation._id === item._id))
        || (this.historyFilter() === 'current' && this.currentReservations().some((reservation) => reservation._id === item._id))
        || (this.historyFilter() === 'upcoming' && this.upcomingReservations().some((reservation) => reservation._id === item._id));
      return matchesQuery
        && matchesHistory
        && (!this.filterDate() || item.date === this.filterDate())
        && (!this.filterTable() || item.table === this.filterTable())
        && (!this.filterStatus() || item.status === this.filterStatus());
    });
  });
  readonly availableTables = computed(() => this.tables().filter((table) => table.status === 'available').length);
  readonly occupiedTables = computed(() => this.tables().filter((table) => table.status === 'occupied').length);

  constructor(
    private readonly restaurant: RestaurantService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {
    this.route.data.subscribe((data) => {
      const customerView = Boolean(data['customerView']);
      this.customerView.set(customerView);
      const initialTab = data['initialTab'];
      this.activeTab.set(customerView ? 'reservations' : initialTab === 'reservations' || initialTab === 'tables' ? initialTab : 'overview');
      void this.loadData();
    });
    this.refreshTimer = setInterval(() => {
      if (!document.hidden) void this.loadData();
    }, 30_000);
  }

  ngOnDestroy(): void {
    clearInterval(this.refreshTimer);
  }

  guestCount(items: Reservation[]): number {
    return items.reduce((total, item) => total + item.guests, 0);
  }

  private currentTime(): string {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  setSearchQuery(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  setFilterDate(event: Event): void {
    this.filterDate.set((event.target as HTMLInputElement).value);
  }

  setFilterTable(event: Event): void {
    this.filterTable.set((event.target as HTMLSelectElement).value);
  }

  setFilterStatus(event: Event): void {
    this.filterStatus.set((event.target as HTMLSelectElement).value);
  }

  exportReservations(): void {
    downloadCsv(`terracotta-reservations-${localDateString()}.csv`, reservationsCsv(this.filteredReservations()));
  }

  editReservation(reservation: Reservation): void {
    this.editingReservation.set(reservation);
    this.activeTab.set('reservations');
  }

  async reservationUpdated(): Promise<void> {
    this.editingReservation.set(null);
    this.success.set('Reservation details updated.');
    await this.loadData();
  }

  openTableForm(): void {
    this.editingTable.set(null);
    this.showTableForm.set(true);
  }

  editTable(table: RestaurantTable): void {
    this.editingTable.set(table);
    this.showTableForm.set(true);
  }

  closeTableForm(): void {
    this.editingTable.set(null);
    this.showTableForm.set(false);
  }

  async loadData(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [reservations, tables] = await Promise.all([
        this.restaurant.getReservations(),
        this.admin() ? this.restaurant.getTables() : Promise.resolve([]),
      ]);
      this.reservations.set(reservations);
      this.tables.set(tables);
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to load restaurant data.'));
    } finally {
      this.loading.set(false);
    }
  }

  async updateReservation(id: string, status: Reservation['status']): Promise<void> {
    try {
      await this.restaurant.updateReservation(id, status);
      this.success.set(`Reservation marked ${status}.`);
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to update reservation.'));
    }
  }

  async assignTable(id: string, table: string): Promise<void> {
    try {
      await this.restaurant.assignReservationTable(id, table);
      this.success.set(table ? `Reservation assigned to table ${table}.` : 'Reservation is now unassigned.');
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to assign table.'));
    }
  }

  async removeReservation(id: string): Promise<void> {
    if (!window.confirm('Remove this reservation? This cannot be undone.')) return;
    try {
      await this.restaurant.deleteReservation(id);
      this.success.set('Reservation removed.');
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to remove reservation.'));
    }
  }

  async cancelReservation(id: string): Promise<void> {
    if (!window.confirm('Cancel this reservation? Your table will be released and this action cannot be undone.')) return;
    try {
      await this.restaurant.cancelReservation(id);
      this.success.set('Reservation cancelled.');
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to cancel reservation.'));
    }
  }

  async updateTable(id: string, status: RestaurantTable['status']): Promise<void> {
    try {
      await this.restaurant.updateTable(id, status);
      this.success.set(`Table marked ${status}.`);
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to update table.'));
    }
  }

  reservationCreated(assigned: boolean): void {
    this.showBooking.set(false);
    this.error.set('');
    this.success.set(assigned
      ? 'Your reservation request has been submitted and a suitable table was reserved.'
      : 'Your reservation request has been submitted. The team will assign a table shortly.');
    void this.loadData();
  }

  tableSaved(): void {
    const updated = this.editingTable() !== null;
    this.closeTableForm();
    this.error.set('');
    this.success.set(updated ? 'Table details updated.' : 'Table added successfully.');
    void this.loadData();
  }

  async removeTable(id: string): Promise<void> {
    if (!window.confirm('Remove this table from the floor?')) return;
    try {
      await this.restaurant.deleteTable(id);
      this.success.set('Table removed.');
      await this.loadData();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to remove table.'));
    }
  }

  async openReservations(): Promise<void> {
    await this.router.navigateByUrl('/admin/reservations');
  }

  signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/login');
  }
}
