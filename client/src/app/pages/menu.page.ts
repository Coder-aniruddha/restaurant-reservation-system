import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MenuItem, MenuItemInput } from '../models';
import { AuthService } from '../services/auth.service';
import { RestaurantService } from '../services/restaurant.service';
import { SidebarComponent } from '../shared/sidebar.component';
import { errorMessage } from '../shared/error-message';

interface CartLine {
  item: MenuItem;
  quantity: number;
}

@Component({
  selector: 'app-menu-page',
  imports: [ReactiveFormsModule, SidebarComponent],
  styles: [`
    .menu-layout{display:grid;grid-template-columns:minmax(0,1fr) 310px;align-items:start;gap:16px;min-width:0}
    .menu-layout>*{min-width:0}
    .menu-toolbar{display:flex;align-items:end;gap:12px;margin-bottom:18px}
    .menu-toolbar label,.menu-form label,.order-note{display:grid;gap:7px;color:#5d5a52;font-size:10px;font-weight:600}
    .menu-search{flex:1}
    .menu-toolbar input,.menu-toolbar select,.menu-form input,.menu-form textarea,.order-note textarea{width:100%;border:1px solid var(--line);border-radius:5px;background:var(--white);padding:10px 11px;outline:none;color:var(--ink);font-size:11px}
    .menu-toolbar input:focus,.menu-toolbar select:focus,.menu-form input:focus,.menu-form textarea:focus,.order-note textarea:focus{border-color:#7fa8c5;box-shadow:0 0 0 3px #e1edf6}
    .menu-card-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
    .menu-card{overflow:hidden;border:1px solid var(--line);border-radius:8px;background:var(--white)}
    .menu-card-art{height:145px;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 50% 120%,#a9cce3 0 20%,transparent 21%),linear-gradient(135deg,#e5eef6,#d7e8f3);color:#315f84;font-size:30px}
    .menu-card-art img{display:block;width:100%;height:100%;object-fit:cover}
    .menu-card-body{padding:14px}
    .menu-card-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .menu-card-heading strong{font-family:var(--serif);font-size:15px;color:var(--green)}
    .menu-card h2{font:500 17px var(--serif);margin:8px 0 5px}
    .menu-card p{min-height:31px;color:#858279;font-size:10px;line-height:1.55;margin:0 0 12px}
    .menu-add{width:100%;padding:9px}
    .menu-admin-actions{display:flex;flex-wrap:wrap;gap:2px}
    .menu-availability{display:inline-block;margin-top:8px;color:#315f84;font-size:9px;font-weight:600}
    .menu-availability.unavailable{color:#a15e54}
    .menu-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .menu-form textarea,.order-note textarea{resize:vertical}
    .menu-available{display:flex!important;align-items:center;gap:8px!important}
    .menu-available input{width:auto}
    .menu-form-actions{display:flex;align-items:center;gap:9px}
    .order-cart{position:sticky;top:15px}
    .empty-cart{padding:18px 0;color:#96938b;font-size:11px;line-height:1.6}
    .cart-lines{display:grid}
    .cart-line{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 0;border-top:1px solid #f1f0ec}
    .cart-line>div:first-child{display:grid;gap:4px}
    .cart-line strong{font-size:10px}
    .cart-line span{color:#8b8981;font-size:9px}
    .quantity-control{display:flex;align-items:center;gap:8px}
    .quantity-control button{width:23px;height:23px;border:1px solid var(--line);border-radius:5px;background:var(--white);color:var(--green)}
    .quantity-control span{min-width:10px;text-align:center;color:var(--ink)}
    .order-note{margin-top:12px}
    .cart-total{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:13px;margin-top:14px;color:#77746c;font-size:11px}
    .cart-total strong{font-family:var(--serif);font-size:19px;color:var(--ink)}
    .pickup-note{color:#8b8981;font-size:9px;line-height:1.5}
    .checkout-button{width:100%;margin-top:5px}
    .checkout-button span{margin-left:auto}
    @media(max-width:1200px){.menu-layout{grid-template-columns:minmax(0,1fr)}.order-cart{position:static}.menu-card-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:900px){.menu-card-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:760px){.menu-card-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.menu-form{grid-template-columns:1fr 1fr}}
    @media(max-width:480px){.menu-toolbar{align-items:stretch;flex-direction:column}.menu-card-grid,.menu-form{grid-template-columns:1fr}.menu-card-art{height:120px}}
  `],
  template: `
    <div class="app-shell">
      <app-sidebar [user]="user()!" [customerView]="customerView()" (signedOut)="signOut()" />
      <main class="main-content">
        <header class="topbar"><div class="breadcrumb">TERRACOTTA <span>/</span> {{ admin() ? 'MENU MANAGEMENT' : 'OUR MENU' }}</div><div class="date-chip">✳ Made with care</div></header>
        <div class="content-wrap">
          <div class="page-heading">
            <div><span class="eyebrow">{{ admin() ? 'THE KITCHEN' : 'SOMETHING GOOD IS COOKING' }}</span><h1>{{ admin() ? 'A menu worth gathering for.' : 'A little taste of home.' }}</h1><p>{{ admin() ? 'Keep today’s offerings fresh and inviting.' : 'Seasonal favorites, prepared fresh for pickup at the restaurant.' }}</p></div>
            @if (admin()) { <button class="button button-primary" type="button" (click)="startNewItem()">＋ Add a dish</button> }
          </div>
          @if (success()) { <div class="form-success page-success" role="status">{{ success() }}</div> }
          @if (error()) { <div class="form-error page-error" role="alert">{{ error() }}</div> }

          @if (admin() && showForm()) {
            <section class="panel menu-editor">
              <div class="section-heading"><div><span class="eyebrow">MENU EDITOR</span><h2>{{ editingId() ? 'Update dish' : 'Add a dish' }}</h2></div><button class="text-button" type="button" (click)="closeForm()">Close</button></div>
              <form class="menu-form" [formGroup]="form" (ngSubmit)="saveItem()">
                <label>Dish name<input formControlName="name" maxlength="80" placeholder="e.g. Handmade pappardelle"></label>
                <label>Category<input formControlName="category" maxlength="40" placeholder="Mains"></label>
                <label>Price (USD)<input formControlName="price" type="number" min="0.01" max="5000" step="0.01"></label>
                <label class="menu-available"><input formControlName="available" type="checkbox"> Available to order</label>
                <label class="full-width">Food photo URL (HTTPS, optional)<input formControlName="imageUrl" type="url" maxlength="500" placeholder="https://images.example.com/dish.jpg"></label>
                <label class="full-width">Description<textarea formControlName="description" rows="2" maxlength="500" placeholder="A short, appetizing description"></textarea></label>
                @if (submitted() && form.invalid) { <div class="form-error full-width" role="alert">Enter a name, category, valid price, and description under 500 characters.</div> }
                <div class="menu-form-actions full-width"><button class="button button-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : (editingId() ? 'Save changes' : 'Add dish') }}</button><button class="text-button" type="button" (click)="closeForm()">Cancel</button></div>
              </form>
            </section>
          }

          <section class="menu-layout">
            <div class="panel menu-catalog">
              <div class="menu-toolbar">
                <label class="menu-search">Find a favorite<input type="search" [value]="search()" (input)="setSearch($event)" placeholder="Search dishes"></label>
                <label class="menu-category">Category<select [value]="category()" (change)="setCategory($event)"><option value="all">All dishes</option>@for (itemCategory of categories(); track itemCategory) { <option [value]="itemCategory">{{ itemCategory }}</option> }</select></label>
              </div>
              @if (loading()) { <div class="loading-inline">Setting the table…</div> }
              @else if (visibleItems().length === 0) { <div class="empty-state"><strong>No dishes found</strong><span>{{ admin() ? 'Add your first dish or adjust your search.' : 'Try another search or category.' }}</span></div> }
              @else {
                <div class="menu-card-grid">
                  @for (item of visibleItems(); track item._id) {
                    <article class="menu-card">
                      <div class="menu-card-art">
                        @if (hasImage(item)) { <img [src]="item.imageUrl" [alt]="item.name" loading="lazy" (error)="imageFailed(item._id)" /> }
                        @else { <span aria-hidden="true">✳</span> }
                      </div>
                      <div class="menu-card-body"><div class="menu-card-heading"><span class="eyebrow">{{ item.category }}</span><strong>{{ formatPrice(item.priceCents) }}</strong></div><h2>{{ item.name }}</h2><p>{{ item.description || 'Made fresh in our kitchen.' }}</p>
                        @if (admin()) {
                          <div class="menu-admin-actions"><button class="text-button" type="button" (click)="editItem(item)">Edit</button><button class="text-button" type="button" (click)="toggleAvailability(item)">{{ item.available ? 'Mark sold out' : 'Make available' }}</button><button class="text-button delete-button" type="button" (click)="removeItem(item)">Delete</button></div>
                          <span class="menu-availability" [class.unavailable]="!item.available">{{ item.available ? 'Available' : 'Sold out' }}</span>
                        } @else {
                          <button class="button button-primary menu-add" type="button" [disabled]="!item.available" (click)="addToCart(item)">{{ item.available ? '＋ Add to order' : 'Sold out' }}</button>
                        }
                      </div>
                    </article>
                  }
                </div>
              }
            </div>

            @if (!admin()) {
              <aside class="panel order-cart">
                <div class="section-heading"><div><span class="eyebrow">YOUR PICKUP</span><h2>Your order</h2></div><span class="result-count">{{ cartCount() }} items</span></div>
                @if (cart().length === 0) { <div class="empty-cart">Your basket is waiting for something delicious.</div> }
                @else {
                  <div class="cart-lines">
                    @for (line of cart(); track line.item._id) {
                      <div class="cart-line"><div><strong>{{ line.item.name }}</strong><span>{{ formatPrice(line.item.priceCents) }} each</span></div><div class="quantity-control"><button type="button" [attr.aria-label]="'Remove one ' + line.item.name" (click)="changeQuantity(line.item._id, -1)">−</button><span>{{ line.quantity }}</span><button type="button" [attr.aria-label]="'Add one ' + line.item.name" (click)="changeQuantity(line.item._id, 1)">+</button></div></div>
                    }
                  </div>
                  <label class="order-note">Kitchen note <span class="optional">(optional)</span><textarea rows="2" maxlength="500" [value]="orderNotes()" (input)="setOrderNotes($event)" placeholder="Allergies or pickup notes"></textarea></label>
                  <div class="cart-total"><span>Total</span><strong>{{ formatPrice(cartTotalCents()) }}</strong></div>
                  <p class="pickup-note">Pay at the restaurant when you pick up your order.</p>
                  <button class="button button-primary checkout-button" type="button" [disabled]="placingOrder()" (click)="placeOrder()">{{ placingOrder() ? 'Placing order…' : 'Place pickup order' }} <span>→</span></button>
                }
              </aside>
            }
          </section>
        </div>
        <footer class="app-footer">Made with care, served with a little extra.</footer>
      </main>
    </div>
  `,
})
export class MenuPage {
  private readonly auth = inject(AuthService);
  private readonly restaurant = inject(RestaurantService);
  private readonly router = inject(Router);
  readonly user = this.auth.currentUser;
  readonly admin = computed(() => this.user()?.role === 'admin');
  readonly customerView = computed(() => !this.admin());
  readonly items = signal<MenuItem[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly placingOrder = signal(false);
  readonly submitted = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly search = signal('');
  readonly category = signal('all');
  readonly error = signal('');
  readonly success = signal('');
  readonly cart = signal<CartLine[]>([]);
  readonly failedImageIds = signal<Set<string>>(new Set());
  readonly orderNotes = signal('');
  readonly categories = computed(() => [...new Set(this.items().map((item) => item.category))].sort());
  readonly visibleItems = computed(() => {
    const search = this.search().trim().toLowerCase();
    return this.items().filter((item) =>
      (this.admin() || item.available)
      && (this.category() === 'all' || item.category === this.category())
      && (!search || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(search))
    );
  });
  readonly cartCount = computed(() => this.cart().reduce((total, line) => total + line.quantity, 0));
  readonly cartTotalCents = computed(() => this.cart().reduce((total, line) => total + line.item.priceCents * line.quantity, 0));
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    category: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    price: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01), Validators.max(5000)] }),
    imageUrl: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500), Validators.pattern(/^$|^https:\/\/\S+$/i)] }),
    available: new FormControl(true, { nonNullable: true }),
  });

  constructor() {
    void this.loadMenu();
  }

  async loadMenu(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.items.set(await this.restaurant.getMenu());
      this.failedImageIds.set(new Set());
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to load the menu.'));
    } finally {
      this.loading.set(false);
    }
  }

  formatPrice(cents: number): string {
    return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  }

  hasImage(item: MenuItem): boolean {
    return Boolean(item.imageUrl) && !this.failedImageIds().has(item._id);
  }

  imageFailed(id: string): void {
    this.failedImageIds.update((failed) => new Set(failed).add(id));
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  setCategory(event: Event): void {
    this.category.set((event.target as HTMLSelectElement).value);
  }

  setOrderNotes(event: Event): void {
    this.orderNotes.set((event.target as HTMLTextAreaElement).value);
  }

  startNewItem(): void {
    this.form.reset({ name: '', category: '', description: '', price: 0, imageUrl: '', available: true });
    this.editingId.set(null);
    this.submitted.set(false);
    this.showForm.set(true);
  }

  editItem(item: MenuItem): void {
    this.form.reset({
      name: item.name,
      category: item.category,
      description: item.description,
      price: item.priceCents / 100,
      imageUrl: item.imageUrl,
      available: item.available,
    });
    this.editingId.set(item._id);
    this.submitted.set(false);
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
    this.submitted.set(false);
  }

  async saveItem(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    const values = this.form.getRawValue();
    const input: MenuItemInput = {
      name: values.name.trim(),
      category: values.category.trim(),
      description: values.description.trim(),
      priceCents: Math.round(values.price * 100),
      imageUrl: values.imageUrl.trim(),
      available: values.available,
    };
    try {
      const id = this.editingId();
      if (id) await this.restaurant.updateMenuItem(id, input);
      else await this.restaurant.createMenuItem(input);
      this.success.set(id ? 'Dish updated.' : 'Dish added to the menu.');
      this.closeForm();
      await this.loadMenu();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to save this dish.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleAvailability(item: MenuItem): Promise<void> {
    try {
      await this.restaurant.updateMenuItem(item._id, { ...item, available: !item.available });
      this.success.set(item.available ? `${item.name} marked sold out.` : `${item.name} is available again.`);
      await this.loadMenu();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to update dish availability.'));
    }
  }

  async removeItem(item: MenuItem): Promise<void> {
    if (!window.confirm(`Delete ${item.name} from the menu?`)) return;
    try {
      await this.restaurant.deleteMenuItem(item._id);
      this.success.set('Dish removed from the menu.');
      await this.loadMenu();
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to delete this dish.'));
    }
  }

  addToCart(item: MenuItem): void {
    this.cart.update((lines) => {
      const existing = lines.find((line) => line.item._id === item._id);
      if (!existing) return [...lines, { item, quantity: 1 }];
      return lines.map((line) => line.item._id === item._id
        ? { ...line, quantity: Math.min(20, line.quantity + 1) }
        : line);
    });
  }

  changeQuantity(id: string, change: number): void {
    this.cart.update((lines) => lines
      .map((line) => line.item._id === id ? { ...line, quantity: line.quantity + change } : line)
      .filter((line) => line.quantity > 0 && line.quantity <= 20));
  }

  async placeOrder(): Promise<void> {
    if (!this.cart().length) return;
    this.placingOrder.set(true);
    this.error.set('');
    try {
      await this.restaurant.createOrder({
        items: this.cart().map(({ item, quantity }) => ({ menuItem: item._id, quantity })),
        notes: this.orderNotes().trim(),
      });
      this.cart.set([]);
      this.orderNotes.set('');
      await this.router.navigateByUrl('/orders');
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to place your order.'));
    } finally {
      this.placingOrder.set(false);
    }
  }

  signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/login');
  }
}
