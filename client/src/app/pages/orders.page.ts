import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { OrderStatus, RestaurantOrder } from '../models';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';
import { SidebarComponent } from '../shared/sidebar.component';
import { errorMessage } from '../shared/error-message';
import { downloadCsv, ordersCsv } from '../shared/data-export';

@Component({
  selector: 'app-orders-page',
  imports: [SidebarComponent],
  styles: [`
    .order-list{display:grid;gap:13px}
    .order-card{padding:20px}
    .order-card-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .order-card-heading h2{font:500 18px var(--serif);margin:6px 0 0}
    .order-customer{margin-top:10px;color:#7e7b73;font-size:10px}
    .order-items{display:grid;gap:9px;border-top:1px solid #f1f0ec;border-bottom:1px solid #f1f0ec;padding:13px 0;margin-top:14px}
    .order-items>div{display:flex;justify-content:space-between;gap:12px;color:#77746c;font-size:10px}
    .order-items strong{color:var(--ink);font-weight:600}
    .order-kitchen-note{color:#77746c;font-size:10px;line-height:1.6}
    .order-card-footer{display:flex;align-items:end;justify-content:space-between;gap:14px;margin-top:13px}
    .order-card-footer>div{display:grid;gap:3px;color:#88867e;font-size:9px}
    .order-card-footer>div strong{font:500 18px var(--serif);color:var(--ink)}
    .order-card-footer>div small{font-size:9px}
    .order-status-control{display:grid;gap:6px;color:#77746c;font-size:9px}
    .order-status-control select{min-width:125px;border:1px solid var(--line);border-radius:5px;background:var(--white);padding:8px;color:var(--ink);font-size:10px;text-transform:capitalize}
    .status-accepted,.status-preparing{background:#f8f0df;color:#a07b2a}
    .status-ready,.status-completed{background:#dcebf6;color:#315f84}
    .order-heading-actions,.order-filters{display:flex;align-items:center;gap:10px}
    .order-filters{margin-bottom:13px}
    .order-filters input,.order-filters select{border:1px solid var(--line);border-radius:5px;background:var(--white);padding:9px 10px;color:var(--ink);font-size:10px}
    .order-filters input{flex:1;min-width:180px}
    .order-actions{display:flex;align-items:center;gap:8px}
    @media(max-width:480px){.order-card{padding:15px}.order-card-footer{align-items:start}}
  `],
  template: `
    <div class="app-shell">
      <app-sidebar [user]="user()!" [customerView]="customerView()" (signedOut)="signOut()" />
      <main class="main-content">
        <header class="topbar"><div class="breadcrumb">TERRACOTTA <span>/</span> {{ admin() ? 'ORDER MANAGEMENT' : 'YOUR ORDERS' }}</div><div class="date-chip">◷ Pickup orders</div></header>
        <div class="content-wrap">
          <div class="page-heading"><div><span class="eyebrow">{{ admin() ? 'FROM OUR GUESTS' : 'A LITTLE SOMETHING TO LOOK FORWARD TO' }}</span><h1>{{ admin() ? 'Orders from the kitchen.' : 'Your delicious plans.' }}</h1><p>{{ admin() ? 'Keep every pickup order moving smoothly.' : 'Track the status of your pickup orders.' }}</p></div>@if (admin()) { <div class="order-heading-actions"><span class="result-count">{{ filteredOrders().length }} of {{ orders().length }}</span><button class="text-button" type="button" (click)="exportOrders()">Export CSV</button></div> }</div>
          @if (admin()) { <div class="order-filters"><input type="search" aria-label="Search orders" placeholder="Search customer or item" [value]="orderSearch()" (input)="setOrderSearch($event)"><select aria-label="Filter orders by status" [value]="orderStatus()" (change)="setOrderStatus($event)"><option value="">All statuses</option>@for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }</select></div> }
          @if (error()) { <div class="form-error page-error" role="alert">{{ error() }}</div> }
          @if (loading()) { <section class="panel"><div class="loading-inline">Gathering your orders…</div></section> }
          @else if (orders().length === 0) {
            <section class="panel"><div class="empty-state"><span class="empty-icon">✳</span><strong>No orders yet</strong><span>{{ admin() ? 'New pickup orders will appear here.' : 'Find a favorite on the menu and place your first pickup order.' }}</span></div></section>
          } @else {
            <section class="order-list">
              @for (order of filteredOrders(); track order._id) {
                <article class="panel order-card">
                  <div class="order-card-heading"><div><span class="eyebrow">ORDER #{{ order._id.slice(-6).toUpperCase() }}</span><h2>{{ orderDate(order.createdAt) }}</h2></div><span class="status-pill" [class]="'status-pill status-' + order.status">{{ order.status }}</span></div>
                  @if (admin()) { <div class="order-customer">{{ customerName(order) }}</div> }
                  <div class="order-items">@for (item of order.items; track item.menuItem) { <div><span>{{ item.quantity }} × {{ item.name }}</span><strong>{{ formatPrice(item.priceCents * item.quantity) }}</strong></div> }</div>
                  @if (order.notes) { <p class="order-kitchen-note"><strong>Kitchen note:</strong> {{ order.notes }}</p> }
                  <div class="order-card-footer"><div><span>Total</span><strong>{{ formatPrice(order.totalCents) }}</strong><small>{{ order.paymentStatus === 'paid' ? 'Paid securely online' : 'Payment due' }}</small></div>
                    @if (admin()) {
                      <label class="order-status-control">Update status<select [value]="order.status" [attr.aria-label]="'Update order ' + order._id + ' status'" (change)="changeStatus(order._id, $event)">@for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }</select></label>
                    } @else if (order.status === 'pending') {
                      <div class="order-actions">
                        @if (order.paymentStatus !== 'paid') { <button class="button button-primary" type="button" (click)="payOrder(order)">Pay securely</button> }
                        <button class="text-button delete-button" type="button" (click)="cancelOrder(order)">Cancel order</button>
                      </div>
                    }
                  </div>
                </article>
              }
            </section>
          }
        </div>
        <footer class="app-footer">Made with care, served with a little extra.</footer>
      </main>
    </div>
  `,
})
export class OrdersPage {
  private readonly auth = inject(AuthService);
  private readonly restaurant = inject(RestaurantService);
  private readonly router = inject(Router);
  readonly user = this.auth.currentUser;
  readonly admin = computed(() => this.user()?.role === 'admin');
  readonly customerView = computed(() => !this.admin());
  readonly orders = signal<RestaurantOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly statuses: OrderStatus[] = ['pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'];
  readonly orderSearch = signal('');
  readonly orderStatus = signal('');
  readonly filteredOrders = computed(() => {
    const query = this.orderSearch().trim().toLowerCase();
    return this.orders().filter((order) => {
      const customer = typeof order.user === 'string' ? '' : `${order.user.name} ${order.user.email}`;
      const items = order.items.map((item) => item.name).join(' ');
      return (!query || `${customer} ${items}`.toLowerCase().includes(query))
        && (!this.orderStatus() || order.status === this.orderStatus());
    });
  });

  constructor() {
    void this.loadOrders();
  }

  async loadOrders(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.orders.set(await this.restaurant.getOrders());
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to load orders.'));
    } finally {
      this.loading.set(false);
    }
  }

  formatPrice(cents: number): string {
    return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  }

  orderDate(value: string): string {
    return new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  }

  customerName(order: RestaurantOrder): string {
    return typeof order.user === 'string' ? 'Guest' : `${order.user.name} · ${order.user.email}`;
  }

  setOrderSearch(event: Event): void {
    this.orderSearch.set((event.target as HTMLInputElement).value);
  }

  setOrderStatus(event: Event): void {
    this.orderStatus.set((event.target as HTMLSelectElement).value);
  }

  exportOrders(): void {
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`terracotta-orders-${date}.csv`, ordersCsv(this.filteredOrders()));
  }

  changeStatus(id: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const status = this.statuses.find((candidate) => candidate === value);
    if (status) void this.updateStatus(id, status);
  }

  async updateStatus(id: string, status: OrderStatus): Promise<void> {
    try {
      await this.restaurant.updateOrderStatus(id, status);
      await this.loadOrders();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to update order status.'));
    }
  }

  async payOrder(order: RestaurantOrder): Promise<void> {
    try {
      const url = await this.restaurant.createOrderCheckout(order._id);
      window.location.assign(url);
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to start secure payment.'));
    }
  }

  async cancelOrder(order: RestaurantOrder): Promise<void> {
    if (!window.confirm('Cancel this pickup order?')) return;
    try {
      await this.restaurant.cancelOrder(order._id);
      await this.loadOrders();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to cancel this order.'));
    }
  }

  signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/login');
  }
}
