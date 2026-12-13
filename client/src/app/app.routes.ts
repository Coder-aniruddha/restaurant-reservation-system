import { Routes } from '@angular/router';
import { authGuard, adminGuard } from './services/auth.guard';
import { LoginPage } from './pages/login.page';
import { DashboardPage } from './pages/dashboard.page';
import { MenuPage } from './pages/menu.page';
import { OrdersPage } from './pages/orders.page';
import { CustomersPage } from './pages/customers.page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: 'admin', component: DashboardPage, canActivate: [authGuard, adminGuard], data: { customerView: false } },
  { path: 'admin/reservations', component: DashboardPage, canActivate: [authGuard, adminGuard], data: { customerView: false, initialTab: 'reservations' } },
  { path: 'admin/tables', component: DashboardPage, canActivate: [authGuard, adminGuard], data: { customerView: false, initialTab: 'tables' } },
  { path: 'admin/customers', component: CustomersPage, canActivate: [authGuard, adminGuard] },
  { path: 'admin/menu', component: MenuPage, canActivate: [authGuard, adminGuard] },
  { path: 'admin/orders', component: OrdersPage, canActivate: [authGuard, adminGuard] },
  { path: 'reservations', component: DashboardPage, canActivate: [authGuard], data: { customerView: true } },
  { path: 'menu', component: MenuPage, canActivate: [authGuard] },
  { path: 'orders', component: OrdersPage, canActivate: [authGuard] },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: '**', redirectTo: 'login' },
];
