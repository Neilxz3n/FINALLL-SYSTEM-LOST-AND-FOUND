import { Component, OnInit, HostListener, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './notifications.html',
  styleUrls: ['./notifications.css'],
})
export class NotificationsComponent implements OnInit {
  private isBrowser: boolean;

  constructor(
    private router: Router,
    private apiService: ApiService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  welcomeName: string = '';
  email: string = '';
  profileImage: string = '';
  hideSidebar: boolean = false;
  activeTab = 'unread';
  notifications: any[] = [];

  // Real-time: listen for localStorage changes from admin actions
  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (!this.isBrowser) return;
    if (event.key === 'notifications') {
      this.loadNotifications();
    }
  }

  ngOnInit(): void {
    if (!this.isBrowser) return;
    const session = localStorage.getItem('sessionUser');
    if (!session) {
      this.router.navigate(['/login']);
      return;
    }
    const sessionUser = JSON.parse(session);
    this.email = sessionUser.email;
    this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    this.welcomeName =
      localStorage.getItem('welcomeName') || sessionUser.name || this.email.split('@')[0];

    this.loadNotifications();
  }

  loadNotifications(): void {
    // ── Try backend first ────────────────────────────────────
    this.apiService.getNotifications().subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          this.notifications = res.data.map((n: any) => ({
            id: n.id,
            message: n.message,
            status: n.status,
            time: this.formatTime(n.created_at),
            read: n.is_read === 1 || n.is_read === true,
            type: n.type,
            recipientEmail: n.recipient_email,
          }));
          // Keep localStorage in sync for real-time admin panel updates
          if (this.isBrowser) {
            localStorage.setItem(
              'notifications',
              JSON.stringify(this.notifications.map((n) => ({ ...n, recipientEmail: this.email }))),
            );
          }
        }
      },
      error: () => {
        // Fallback: localStorage
        this.loadFromLocalStorage();
      },
    });
  }

  private loadFromLocalStorage(): void {
    if (!this.isBrowser) return;
    const all = JSON.parse(localStorage.getItem('notifications') || '[]');
    this.notifications = all.filter(
      (n: any) => n.recipientEmail === this.email || !n.recipientEmail,
    );
  }

  private formatTime(dateStr: string): string {
    if (!dateStr) return 'Just now';
    const d = new Date(dateStr);
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
    return d.toLocaleDateString();
  }

  filteredNotifications() {
    if (this.activeTab === 'all') return this.notifications;
    return this.notifications.filter((n) => !n.read);
  }

  get unreadCount() {
    return this.notifications.filter((n) => !n.read).length;
  }

  setTab(tab: string) {
    this.activeTab = tab;
  }

  markAllRead(): void {
    // ── Try backend ─────────────────────────────────────────
    this.apiService.markAllNotificationsRead().subscribe({
      next: () => {
        this.notifications.forEach((n) => (n.read = true));
        this.saveToLocalStorage();
      },
      error: () => {
        this.notifications.forEach((n) => (n.read = true));
        this.saveToLocalStorage();
      },
    });
  }

  confirmClearAll(): void {
    if (!this.isBrowser) return;
    if (confirm('Sigurado ka ba? Permanente nimong i-delete ang tanan NIMONG notifications.')) {
      const all = JSON.parse(localStorage.getItem('notifications') || '[]');
      const updated = all.filter((n: any) => n.recipientEmail !== this.email);
      localStorage.setItem('notifications', JSON.stringify(updated));
      this.notifications = [];
    }
  }

  saveToLocalStorage(): void {
    if (!this.isBrowser) return;
    const all = JSON.parse(localStorage.getItem('notifications') || '[]');
    const updated = all.map((g: any) => {
      const match = this.notifications.find(
        (l) => l.message === g.message && l.recipientEmail === g.recipientEmail,
      );
      return match ? match : g;
    });
    localStorage.setItem('notifications', JSON.stringify(updated));
  }

  toggleSidebar() {
    this.hideSidebar = !this.hideSidebar;
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('sessionUser');
    this.router.navigate(['/login']);
  }
}
