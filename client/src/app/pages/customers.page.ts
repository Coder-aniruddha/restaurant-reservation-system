import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Customer } from '../models';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';
import { SidebarComponent } from '../shared/sidebar.component';
import { errorMessage } from '../shared/error-message';

@Component({
  selector: 'app-customers-page',
  imports: [SidebarComponent, ReactiveFormsModule],
  template: `
    <div class="app-shell">
      <app-sidebar [user]="user()!" (signedOut)="signOut()" />
      <main class="main-content">
        <header class="topbar"><div class="breadcrumb">TERRACOTTA <span>/</span> GUEST BOOK</div></header>
        <div class="content-wrap">
          <div class="page-heading">
            <div><span class="eyebrow"><span class="heading-dot"></span>YOUR REGULARS</span><h1>Customers</h1><p>Guest details and reservation history in one place.</p></div>
          </div>
          @if (error()) { <div class="form-error page-error" role="alert">{{ error() }}</div> }
          <section class="panel customer-panel">
            <div class="section-heading">
              <div><span class="eyebrow">CUSTOMER DIRECTORY</span><h2>{{ customers().length }} guests</h2></div>
              <input class="customer-search" type="search" placeholder="Search name, email or phone" aria-label="Search customers" [value]="query()" (input)="setQuery($event)" />
            </div>
            @if (success()) { <div class="form-success" role="status">{{ success() }}</div> }
            @if (editingCustomer(); as editing) {
              <form class="customer-edit-form" [formGroup]="form" (ngSubmit)="saveCustomer(editing.id)">
                <h3>Update {{ editing.name }}</h3>
                <div class="customer-edit-fields">
                  <label>Name<input formControlName="name" maxlength="80" /></label>
                  <label>Email<input formControlName="email" type="email" maxlength="254" /></label>
                  <label>Phone<input formControlName="phone" type="tel" maxlength="40" /></label>
                </div>
                @if (form.invalid && form.touched) { <div class="form-error" role="alert">Enter a valid name, email and phone number.</div> }
                <div class="edit-actions">
                  <button class="button button-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save customer' }}</button>
                  <button class="text-button" type="button" (click)="editingCustomer.set(null)">Cancel</button>
                </div>
              </form>
            }
            @if (loading()) {
              <div class="loading-inline">Gathering your guest book…</div>
            } @else if (filteredCustomers().length === 0) {
              <div class="empty-state"><strong>No customers found</strong><span>Try another search or welcome a new guest.</span></div>
            } @else {
              <div class="customer-list">
                @for (customer of filteredCustomers(); track customer.id) {
                  <article class="customer-row">
                    <div class="avatar">{{ customer.name.slice(0, 1).toUpperCase() }}</div>
                    <div class="customer-main"><strong>{{ customer.name }}</strong><span>{{ customer.email }}</span><span>{{ customer.phone || 'Phone not provided' }}</span></div>
                    <div class="customer-history"><strong>{{ customer.reservationCount }}</strong><span>reservations</span></div>
                    <div class="customer-history"><strong>{{ customer.lastReservationAt ? formatDate(customer.lastReservationAt) : '—' }}</strong><span>last booking</span></div>
                    <button class="text-button" type="button" (click)="editCustomer(customer)">Edit</button>
                  </article>
                }
              </div>
            }
          </section>
        </div>
        <footer class="app-footer">Made with care, served with a little extra.</footer>
      </main>
    </div>
  `,
})
export class CustomersPage {
  private readonly auth = inject(AuthService);
  private readonly restaurant = inject(RestaurantService);
  private readonly router = inject(Router);
  readonly user = this.auth.currentUser;
  readonly customers = signal<Customer[]>([]);
  readonly query = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly editingCustomer = signal<Customer | null>(null);
  readonly saving = signal(false);
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40), Validators.pattern(/^$|^(?=(?:.*\d){7,15}$)\+?[0-9\s().-]{7,40}$/)] }),
  });
  readonly filteredCustomers = computed(() => {
    const term = this.query().trim().toLowerCase();
    return this.customers().filter((customer) =>
      !term || [customer.name, customer.email, customer.phone].some((value) => value.toLowerCase().includes(term)),
    );
  });

  constructor() {
    void this.loadCustomers();
  }

  async loadCustomers(): Promise<void> {
    try {
      this.customers.set(await this.restaurant.getCustomers());
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to load customers.'));
    } finally {
      this.loading.set(false);
    }
  }

  setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  editCustomer(customer: Customer): void {
    this.editingCustomer.set(customer);
    this.error.set('');
    this.form.setValue({ name: customer.name, email: customer.email, phone: customer.phone });
  }

  async saveCustomer(id: string): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await this.restaurant.updateCustomer(id, this.form.getRawValue());
      this.editingCustomer.set(null);
      this.success.set('Customer details updated.');
      await this.loadCustomers();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to update customer.'));
    } finally {
      this.saving.set(false);
    }
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/login');
  }
}
