import { Routes } from '@angular/router';

import { Login } from './pages/login/login';

import { Register } from './pages/register/register';

import { DashboardComponent } from './pages/dashboard/dashboard';

import { FoundItemsComponent } from './pages/found-items/found-items';

import { LostItems } from './pages/lost-items/lost-items';

import { NotificationsComponent } from './pages/notifications/notifications';

import { AdminComponent } from './pages/admin/admin';

import { SettingsComponent } from './pages/settings/settings';
import { ResetPasswordComponent } from './pages/reset-password/reset-password';

export const routes: Routes = [
  // =========================
  // DEFAULT
  // =========================

  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },

  // =========================
  // LOGIN
  // =========================

  {
    path: 'login',
    component: Login,
  },

  // =========================
  // REGISTER
  // =========================

  {
    path: 'register',
    component: Register,
  },

  // =========================
  // DASHBOARD
  // =========================

  {
    path: 'dashboard',
    component: DashboardComponent,
  },

  // =========================
  // REPORT ITEMS
  // =========================

  {
    path: 'found-items',
    component: FoundItemsComponent,
  },

  // =========================
  // CLAIMS
  // =========================

  {
    path: 'lost-items',
    component: LostItems,
  },

  // =========================
  // NOTIFICATIONS
  // =========================

  {
    path: 'notifications',
    component: NotificationsComponent,
  },

  // =========================
  // SETTINGS
  // =========================

  {
    path: 'settings',
    component: SettingsComponent,
  },

  // =========================
  // RESET PASSWORD
  // =========================

  {
    path: 'reset-password',
    component: ResetPasswordComponent,
  },

  // =========================
  // ADMIN
  // =========================

  {
    path: 'admin',
    component: AdminComponent,
  },

  // =========================
  // INVALID ROUTE
  // =========================

  {
    path: '**',
    redirectTo: 'login',
  },
];
