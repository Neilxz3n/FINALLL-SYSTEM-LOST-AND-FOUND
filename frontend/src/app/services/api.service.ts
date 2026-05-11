import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private api = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // ─── Found Items ──────────────────────────────────────────────
  getFoundItems(params?: any): Observable<any> {
    return this.http.get(`${this.api}/found-items`, { params });
  }

  createFoundItem(item: any): Observable<any> {
    return this.http.post(`${this.api}/found-items`, item);
  }

  updateFoundItem(id: number, item: any): Observable<any> {
    return this.http.put(`${this.api}/found-items/${id}`, item);
  }

  deleteFoundItem(id: number): Observable<any> {
    return this.http.delete(`${this.api}/found-items/${id}`);
  }

  updateFoundItemStatus(id: number, status: string): Observable<any> {
    return this.http.patch(`${this.api}/found-items/${id}/status`, { status });
  }

  // ─── Lost Items ───────────────────────────────────────────────
  getLostItems(params?: any): Observable<any> {
    return this.http.get(`${this.api}/lost-items`, { params });
  }

  createLostItem(item: any): Observable<any> {
    return this.http.post(`${this.api}/lost-items`, item);
  }

  updateLostItemStatus(id: number, status: string): Observable<any> {
    return this.http.patch(`${this.api}/lost-items/${id}/status`, { status });
  }

  deleteLostItem(id: number): Observable<any> {
    return this.http.delete(`${this.api}/lost-items/${id}`);
  }

  // ─── Claims ───────────────────────────────────────────────────
  getClaims(params?: any): Observable<any> {
    return this.http.get(`${this.api}/claims`, { params });
  }

  createClaim(claim: any): Observable<any> {
    return this.http.post(`${this.api}/claims`, claim);
  }

  updateClaimStatus(id: number, status: string, note?: string): Observable<any> {
    return this.http.patch(`${this.api}/claims/${id}/status`, { status, note });
  }

  deleteClaim(id: number): Observable<any> {
    return this.http.delete(`${this.api}/claims/${id}`);
  }

  // ─── Notifications ────────────────────────────────────────────
  getNotifications(): Observable<any> {
    return this.http.get(`${this.api}/notifications`);
  }

  markNotificationRead(id: number): Observable<any> {
    return this.http.patch(`${this.api}/notifications/${id}/read`, {});
  }

  markAllNotificationsRead(): Observable<any> {
    return this.http.patch(`${this.api}/notifications/read-all`, {});
  }

  // ─── Profile / Auth ───────────────────────────────────────────
  updateProfile(data: { name: string; profile_image?: string }): Observable<any> {
    return this.http.put(`${this.api}/auth/profile`, data);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<any> {
    return this.http.put(`${this.api}/auth/change-password`, { currentPassword, newPassword });
  }

  getProfile(): Observable<any> {
    return this.http.get(`${this.api}/auth/profile`);
  }

  // ─── Admin: Users ─────────────────────────────────────────────
  getUsers(): Observable<any> {
    return this.http.get(`${this.api}/auth/users`);
  }

  deleteUser(id: number): Observable<any> {
    return this.http.delete(`${this.api}/auth/users/${id}`);
  }

  updateUser(id: number, data: { name: string; role?: string }): Observable<any> {
    return this.http.put(`${this.api}/auth/users/${id}`, data);
  }
}
