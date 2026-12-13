import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { User } from '../models';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  styles: [`
    @media (max-width: 760px) {
      .side-nav a span { font-size: 16px; }
    }
  `],
  template: `
    <aside class="sidebar">
      <a class="brand" [routerLink]="customerView ? '/reservations' : '/admin'">
        <span class="brand-mark">✳</span><span>terracotta<small>THE NEIGHBORHOOD TABLE</small></span>
      </a>
      <div class="nav-caption">WORKSPACE</div>
      <nav class="side-nav">
        @if (!customerView) {
          <a routerLink="/admin" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"><span>◫</span>Overview</a>
        }
        <a [routerLink]="customerView ? '/reservations' : '/admin/reservations'" routerLinkActive="active"><span>▦</span>{{ customerView ? 'My reservations' : 'Reservations' }}</a>
        @if (!customerView) {
          <a routerLink="/admin/tables" routerLinkActive="active"><span>♧</span>Tables</a>
          <a routerLink="/admin/customers" routerLinkActive="active"><span>♙</span>Customers</a>
        }
        <a [routerLink]="customerView ? '/menu' : '/admin/menu'" routerLinkActive="active"><span>✳</span>{{ customerView ? 'Order food' : 'Menu' }}</a>
        <a [routerLink]="customerView ? '/orders' : '/admin/orders'" routerLinkActive="active"><span>◷</span>{{ customerView ? 'My orders' : 'Orders' }}</a>
      </nav>
      @if (!customerView) {
        <div class="sidebar-note"><span class="status-dot"></span>Service is live<small>Your dining room is open</small></div>
      }
      <div class="profile">
        <div class="avatar">{{ user.name.slice(0, 1).toUpperCase() }}</div>
        <div class="profile-info"><strong>{{ user.name }}</strong><span>{{ user.role === 'admin' ? 'Administrator' : 'Guest account' }}</span></div>
        <button class="icon-button" type="button" aria-label="Sign out" (click)="signedOut.emit()">↗</button>
      </div>
    </aside>
  `,
})
export class SidebarComponent {
  @Input({ required: true }) user!: User;
  @Input() customerView = false;
  @Output() signedOut = new EventEmitter<void>();
}
