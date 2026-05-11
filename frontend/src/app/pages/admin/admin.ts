import { Component, OnInit, HostListener, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { forkJoin } from 'rxjs';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../services/data';
import { EmailService } from '../../services/email.service';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.html',
  styleUrls: ['./admin.css'],
})
export class AdminComponent implements OnInit {
  private isBrowser: boolean;

  constructor(
    private router: Router,
    private dataService: DataService,
    private emailService: EmailService,
    private apiService: ApiService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  activeTab: string = 'overview';
  adminName: string = '';
  items: any[] = [];        // all found + lost reports
  usersList: any[] = [];
  claimsList: any[] = [];

  toast: { message: string; type: 'success' | 'error' } | null = null;
  private toastTimer: any = null;

  private updatingStatus = false;

  searchText: string = '';
  claimsCurrentPage: number = 1;
  claimsPerPage: number = 10;

  // ── Status update loading map (itemId -> bool) ────────────────
  statusLoading: { [key: string]: boolean } = {};

  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (!this.isBrowser) return;
    if (this.updatingStatus) return;
    const trackedKeys = ['reports', 'claims', 'users', 'notifications'];
    if (trackedKeys.includes(event.key!)) {
      this.refreshData();
    }
  }

  ngOnInit() {
    if (!this.isBrowser) return;
    this.adminName = localStorage.getItem('welcomeName') || 'Administrator';
    this.refreshData();
  }

  // ── Refresh all data ─────────────────────────────────────────
  refreshData() {
    this.loadUsers();
    this.loadClaimsFromBackend();
    this.loadReportsFromBackend();
  }

  loadReportsFromBackend() {
    forkJoin({
      found: this.apiService.getFoundItems(),
      lost: this.apiService.getLostItems(),
    }).subscribe({
      next: ({ found, lost }: any) => {
        const mapItem = (item: any, type: string) => ({
          id: item.id,
          name: item.name || 'Unnamed',
          category: item.category || 'General',
          location: item.location || 'N/A',
          status: item.status || 'pending',
          date: item.date,
          description: item.description || '',
          photo: item.photo || '',
          reportedBy: item.reporter_email || '',
          type,
        });

        const foundItems =
          found?.success && found?.data ? found.data.map((i: any) => mapItem(i, 'found')) : [];
        const lostItems =
          lost?.success && lost?.data ? lost.data.map((i: any) => mapItem(i, 'lost')) : [];

        const combined = [...foundItems, ...lostItems].sort(
          (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
        );

        if (combined.length > 0) {
          if (this.isBrowser) localStorage.setItem('reports', JSON.stringify(combined));
          this.items = combined;
        } else {
          this.items = this.dataService.getItems();
        }
      },
      error: () => {
        this.items = this.dataService.getItems();
      },
    });
  }

  loadClaimsFromBackend() {
    this.apiService.getClaims().subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const mapped = res.data.map((c: any) => ({
            id: c.id,
            name: c.item_name || 'Unnamed',
            reportedBy: c.claimant_email || c.reporter_email || '',
            claimantName: c.claimant_name || '',
            description: c.description || '',
            status: c.status || 'pending',
            photo: c.proof_image || '',
            location: c.location || '',
            date: c.created_at,
            type: 'claim_request',
          }));
          if (this.isBrowser) localStorage.setItem('claims', JSON.stringify(mapped));
          this.claimsList = mapped;
        } else {
          this.loadAllClaimsFromLocal();
        }
      },
      error: () => {
        this.loadAllClaimsFromLocal();
      },
    });
  }

  loadAllClaimsFromLocal() {
    if (!this.isBrowser) return;
    this.claimsList = JSON.parse(localStorage.getItem('claims') || '[]');
  }

  loadUsers() {
    this.apiService.getUsers().subscribe({
      next: (res: any) => {
        if (res.success && res.users) {
          this.usersList = res.users.map((u: any) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            provider: u.google_id ? 'google' : 'email',
            picture: u.google_picture || '',
            created_at: u.created_at,
          }));
          if (this.isBrowser) localStorage.setItem('users', JSON.stringify(this.usersList));
        } else {
          this.usersList = this.isBrowser
            ? JSON.parse(localStorage.getItem('users') || '[]')
            : [];
        }
      },
      error: () => {
        this.usersList = this.isBrowser
          ? JSON.parse(localStorage.getItem('users') || '[]')
          : [];
      },
    });
  }

  switchTab(tabName: string) {
    this.activeTab = tabName;
    this.searchText = '';
    this.claimsCurrentPage = 1;
  }

  get currentSource() {
    if (this.activeTab === 'claims') return this.claimsList;
    if (this.activeTab === 'users') return this.usersList;
    return this.items;
  }

  get filteredItems() {
    if (!this.searchText) return this.currentSource;
    const s = this.searchText.toLowerCase();
    return this.currentSource.filter(
      (item) =>
        (item.name && item.name.toLowerCase().includes(s)) ||
        (item.reportedBy && item.reportedBy.toLowerCase().includes(s)) ||
        (item.email && item.email.toLowerCase().includes(s)) ||
        (item.status && item.status.toLowerCase().includes(s)),
    );
  }

  onSearchChange() {
    this.claimsCurrentPage = 1;
  }
  get recentActivities() {
    return this.items.slice(0, 10);
  }
  get paginatedClaims() {
    const start = (this.claimsCurrentPage - 1) * this.claimsPerPage;
    return this.filteredItems.slice(start, start + this.claimsPerPage);
  }
  nextPage() {
    if (this.claimsCurrentPage * this.claimsPerPage < this.filteredItems.length)
      this.claimsCurrentPage++;
  }
  prevPage() {
    if (this.claimsCurrentPage > 1) this.claimsCurrentPage--;
  }
  get currentPage() {
    return this.claimsCurrentPage;
  }

  // ── Get safe status string ────────────────────────────────────
  getStatus(item: any): string {
    return (item?.status || 'pending').toLowerCase();
  }

  // ── Status helpers for reports tab ────────────────────────────
  // Found items: pending → unclaimed → claimed (NO 'approved' state)
  // Lost items:  pending → approved → claimed  (has 'rejected' too)
  canApprove(item: any): boolean {
    const s = this.getStatus(item);
    if (item.type === 'found') return s === 'pending';    // pending → unclaimed
    if (item.type === 'lost') return s === 'pending';     // pending → approved
    if (item.type === 'claim_request') return s === 'pending';
    return false;
  }

  canReject(item: any): boolean {
    const s = this.getStatus(item);
    return s === 'pending';
  }

  canMarkClaimed(item: any): boolean {
    const s = this.getStatus(item);
    if (item.type === 'found') return s === 'unclaimed';  // unclaimed → claimed
    if (item.type === 'lost') return s === 'approved';    // approved → claimed
    if (item.type === 'claim_request') return s === 'approved';
    return false;
  }

  // ── Correct new status based on item type ─────────────────────
  // For FOUND items: "approve" means set to 'unclaimed' (not 'approved')
  private getApproveStatus(item: any): string {
    if (item.type === 'found') return 'unclaimed';
    return 'approved'; // lost items and claims use 'approved'
  }

  loadUsers_edit() {
    this.loadUsers();
  }

  removeUser(user: any) {
    if (confirm(`Are you sure you want to remove ${user.email}?`)) {
      this.usersList = this.usersList.filter((u) => u.email !== user.email);
      if (this.isBrowser) localStorage.setItem('users', JSON.stringify(this.usersList));
      if (user.id) {
        this.apiService.deleteUser(user.id).subscribe({ error: () => {} });
      }
      alert('User removed successfully.');
    }
  }

  editUser(user: any) {
    const newName = prompt('Edit name for ' + user.email, user.name || '');
    if (newName !== null && newName.trim()) {
      user.name = newName.trim();
      if (this.isBrowser) localStorage.setItem('users', JSON.stringify(this.usersList));
      if (user.id) {
        this.apiService
          .updateUser(user.id, { name: newName.trim() })
          .subscribe({ error: () => {} });
      }
      alert('User updated successfully.');
    }
  }

  // ── Toast ──────────────────────────────────────────────────────
  showToast(message: string, type: 'success' | 'error'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast = { message, type };
    this.toastTimer = setTimeout(() => (this.toast = null), 5000);
  }

  private resolveClaimantEmail(item: any): string {
    if (item.reportedBy && item.reportedBy.includes('@')) return item.reportedBy;
    if (!this.isBrowser) return '';
    const users: any[] = JSON.parse(localStorage.getItem('users') || '[]');
    const match = users.find((u) => u.name === item.claimantName || u.name === item.reportedBy);
    return match?.email || '';
  }

  private resolveClaimantName(item: any): string {
    return item.claimantName || item.reportedBy?.split('@')[0] || 'User';
  }

  // ── Optimistic status update ──────────────────────────────────
  private applyStatusUpdate(item: any, newStatus: string): void {
    item.status = newStatus;

    const ci = this.claimsList.findIndex(
      (c) =>
        (item.id && c.id === item.id) || (c.name === item.name && c.reportedBy === item.reportedBy),
    );
    if (ci !== -1) this.claimsList[ci].status = newStatus;

    const ii = this.items.findIndex(
      (i) =>
        (item.id && i.id === item.id) || (i.name === item.name && i.reportedBy === item.reportedBy),
    );
    if (ii !== -1) this.items[ii].status = newStatus;

    if (!this.isBrowser) return;

    const claims = JSON.parse(localStorage.getItem('claims') || '[]');
    const li = item.id
      ? claims.findIndex((c: any) => c.id === item.id)
      : claims.findIndex((c: any) => c.name === item.name && c.reportedBy === item.reportedBy);
    if (li !== -1) {
      claims[li].status = newStatus;
      localStorage.setItem('claims', JSON.stringify(claims));
    }

    const reports = JSON.parse(localStorage.getItem('reports') || '[]');
    const ri = item.id
      ? reports.findIndex((r: any) => r.id === item.id)
      : reports.findIndex((r: any) => r.name === item.name && r.reportedBy === item.reportedBy);
    if (ri !== -1) {
      reports[ri].status = newStatus;
      localStorage.setItem('reports', JSON.stringify(reports));
    }
  }

  private signalDashboard(): void {
    if (!this.isBrowser) return;
    localStorage.setItem('status_updated_at', Date.now().toString());
  }

  // ── Pick correct backend endpoint ────────────────────────────
  private backendStatusUpdate(item: any, newStatus: string) {
    if (!item.id) return null;
    if (item.type === 'claim_request') return this.apiService.updateClaimStatus(item.id, newStatus);
    if (item.type === 'lost') return this.apiService.updateLostItemStatus(item.id, newStatus);
    // found items: map 'approved' → 'unclaimed' at the API level
    const foundStatus = newStatus === 'approved' ? 'unclaimed' : newStatus;
    return this.apiService.updateFoundItemStatus(item.id, foundStatus);
  }

  private setStatusLoading(item: any, val: boolean) {
    const key = item.id ? String(item.id) : `${item.name}_${item.reportedBy}`;
    this.statusLoading[key] = val;
  }

  isStatusLoading(item: any): boolean {
    const key = item.id ? String(item.id) : `${item.name}_${item.reportedBy}`;
    return !!this.statusLoading[key];
  }

  // ── Core Actions ─────────────────────────────────────────────
  approve(item: any) {
    const newStatus = this.getApproveStatus(item);  // 'unclaimed' for found, 'approved' for lost/claim
    const email = this.resolveClaimantEmail(item);
    const name = this.resolveClaimantName(item);
    const isClaim = item.type === 'claim_request';
    const label = item.type === 'found' ? 'unclaimed' : 'approved';

    this.applyStatusUpdate(item, newStatus);

    this.sendNotification({
      message: isClaim
        ? `✅ Ang imong claim para sa "${item.name}" gi-APPROVED na. Palihog adto sa office para makuha.`
        : item.type === 'found'
          ? `✅ Ang imong found report para sa "${item.name}" gi-verified. Status: UNCLAIMED.`
          : `✅ Ang imong report para sa "${item.name}" gi-APPROVED na sa admin.`,
      status: 'success',
      time: 'Just now',
      type: isClaim ? 'claims' : 'report',
      recipientEmail: item.reportedBy,
    });

    this.updatingStatus = true;
    this.setStatusLoading(item, true);
    const req = this.backendStatusUpdate(item, newStatus);
    if (req) {
      req.subscribe({
        next: () => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          // Reload to confirm DB state
          setTimeout(() => this.loadReportsFromBackend(), 500);
        },
        error: (err: any) => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          console.error('Approve error:', err);
        },
      });
    } else {
      this.updatingStatus = false;
      this.setStatusLoading(item, false);
      this.signalDashboard();
    }

    if (email) {
      this.emailService
        .sendClaimNotification(email, name, item.name, 'approved', '', isClaim ? 'claim' : 'report')
        .subscribe((result) => {
          this.showToast(
            result.success
              ? `✅ ${isClaim ? 'Claim' : 'Report'} APPROVED — Email sent to ${email}`
              : `✅ ${item.type === 'found' ? 'Set to UNCLAIMED' : 'APPROVED'} (email: ${result.message})`,
            result.success ? 'success' : 'error',
          );
        });
    } else {
      this.showToast(
        `✅ "${item.name}" set to ${label.toUpperCase()}`,
        'success',
      );
    }
  }

  reject(item: any) {
    const email = this.resolveClaimantEmail(item);
    const name = this.resolveClaimantName(item);
    const isClaim = item.type === 'claim_request';

    this.applyStatusUpdate(item, 'rejected');

    this.sendNotification({
      message: isClaim
        ? `❌ Ang imong claim para sa "${item.name}" gi-reject. Palihog paghatag og dugang proof.`
        : `❌ Ang imong report para sa "${item.name}" gi-REJECTED sa admin.`,
      status: 'rejected',
      time: 'Just now',
      type: isClaim ? 'claims' : 'report',
      recipientEmail: item.reportedBy,
    });

    this.updatingStatus = true;
    this.setStatusLoading(item, true);
    const req = this.backendStatusUpdate(item, 'rejected');
    if (req) {
      req.subscribe({
        next: () => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          setTimeout(() => this.loadReportsFromBackend(), 500);
        },
        error: (err: any) => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          console.error('Reject error:', err);
        },
      });
    } else {
      this.updatingStatus = false;
      this.setStatusLoading(item, false);
      this.signalDashboard();
    }

    if (email) {
      this.emailService
        .sendClaimNotification(email, name, item.name, 'rejected', '', isClaim ? 'claim' : 'report')
        .subscribe((result) => {
          this.showToast(
            result.success
              ? `❌ REJECTED — Email sent to ${email}`
              : `❌ REJECTED (email failed: ${result.message})`,
            result.success ? 'success' : 'error',
          );
        });
    } else {
      this.showToast(`❌ "${item.name}" has been REJECTED`, 'error');
    }
  }

  markClaimed(item: any) {
    const email = this.resolveClaimantEmail(item);
    const name = this.resolveClaimantName(item);
    const isClaim = item.type === 'claim_request';

    this.applyStatusUpdate(item, 'claimed');

    this.sendNotification({
      message: isClaim
        ? `📦 Transaction Complete: Malampuson nimong nakuha ang "${item.name}".`
        : `📦 "${item.name}" gi-marked as CLAIMED sa admin.`,
      status: 'success',
      time: 'Just now',
      type: isClaim ? 'claims' : 'report',
      recipientEmail: item.reportedBy,
    });

    this.updatingStatus = true;
    this.setStatusLoading(item, true);
    const req = this.backendStatusUpdate(item, 'claimed');
    if (req) {
      req.subscribe({
        next: () => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          setTimeout(() => this.loadReportsFromBackend(), 500);
        },
        error: (err: any) => {
          this.updatingStatus = false;
          this.setStatusLoading(item, false);
          this.signalDashboard();
          console.error('Mark claimed error:', err);
        },
      });
    } else {
      this.updatingStatus = false;
      this.setStatusLoading(item, false);
      this.signalDashboard();
    }

    if (email) {
      this.emailService
        .sendClaimNotification(email, name, item.name, 'claimed', '', isClaim ? 'claim' : 'report')
        .subscribe((result) => {
          this.showToast(
            result.success
              ? `📦 Marked CLAIMED — Email sent to ${email}`
              : `📦 CLAIMED (email failed: ${result.message})`,
            result.success ? 'success' : 'error',
          );
        });
    } else {
      this.showToast(`📦 "${item.name}" marked as CLAIMED`, 'success');
    }
  }

  sendNotification(notif: any) {
    if (!this.isBrowser) return;
    const notifications = JSON.parse(localStorage.getItem('notifications') || '[]');
    notifications.unshift({ ...notif, read: false });
    localStorage.setItem('notifications', JSON.stringify(notifications));
  }

  syncClaimStatus(item: any, newStatus: string) {
    this.applyStatusUpdate(item, newStatus);
  }

  deleteItem(item: any) {
    if (item.id) {
      if (item.type === 'claim_request') {
        this.apiService.deleteClaim(item.id).subscribe({
          next: () => this.refreshData(),
          error: () => {},
        });
      } else if (item.type === 'lost') {
        this.apiService.deleteLostItem(item.id).subscribe({
          next: () => this.refreshData(),
          error: () => {},
        });
      } else {
        this.apiService.deleteFoundItem(item.id).subscribe({
          next: () => this.refreshData(),
          error: () => {},
        });
      }
    }

    this.dataService.deleteItem(item);
    if (this.isBrowser) {
      let reports = JSON.parse(localStorage.getItem('reports') || '[]');
      reports = reports.filter(
        (r: any) => !(r.id === item.id || (r.name === item.name && r.reportedBy === item.reportedBy)),
      );
      localStorage.setItem('reports', JSON.stringify(reports));

      let claims = JSON.parse(localStorage.getItem('claims') || '[]');
      claims = claims.filter(
        (c: any) => !(c.id === item.id || (c.name === item.name && c.reportedBy === item.reportedBy)),
      );
      localStorage.setItem('claims', JSON.stringify(claims));
    }

    this.items = this.items.filter(
      (i) => !(i.id === item.id || (i.name === item.name && i.reportedBy === item.reportedBy)),
    );
    this.claimsList = this.claimsList.filter(
      (c) => !(c.id === item.id || (c.name === item.name && c.reportedBy === item.reportedBy)),
    );

    if (!item.id) this.refreshData();
  }

  // ── Modals & Drawer ────────────────────────────────────────────
  selectedItem: any = null;
  confirmAction: string = '';
  confirmItem: any = null;
  confirmMessage: string = '';

  viewItem(item: any) {
    this.selectedItem = { ...item }; // clone so we don't mutate source
    if (this.isBrowser) document.body.classList.add('drawer-open');
  }
  closeModal() {
    this.selectedItem = null;
    if (this.isBrowser) document.body.classList.remove('drawer-open');
  }

  confirmApprove(item: any) {
    this.confirmAction = 'approve';
    this.confirmItem = item;
    const label = item.type === 'claim_request' ? 'claim request' : 'report';
    const newStat = item.type === 'found' ? 'UNCLAIMED' : 'APPROVED';
    this.confirmMessage = `Set this ${label} for "${item.name}" to ${newStat}?`;
  }
  confirmReject(item: any) {
    this.confirmAction = 'reject';
    this.confirmItem = item;
    const label = item.type === 'claim_request' ? 'claim request' : 'report';
    this.confirmMessage = `Reject this ${label} for "${item.name}"?`;
  }
  confirmClaimed(item: any) {
    this.confirmAction = 'claimed';
    this.confirmItem = item;
    this.confirmMessage = `Mark "${item.name}" as CLAIMED? This confirms the item has been handed over to the owner.`;
  }
  confirmDelete(item: any) {
    this.confirmAction = 'delete';
    this.confirmItem = item;
    this.confirmMessage = `⚠️ Permanently DELETE "${item.name}"? This cannot be undone.`;
  }

  executeAction() {
    if (this.confirmAction === 'approve') this.approve(this.confirmItem);
    else if (this.confirmAction === 'reject') this.reject(this.confirmItem);
    else if (this.confirmAction === 'claimed') this.markClaimed(this.confirmItem);
    else if (this.confirmAction === 'delete') this.deleteItem(this.confirmItem);
    this.cancelAction();
    this.closeModal();
  }

  cancelAction() {
    this.confirmAction = '';
    this.confirmItem = null;
    this.confirmMessage = '';
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('role');
    localStorage.removeItem('sessionUser');
    localStorage.removeItem('welcomeName');
    this.router.navigate(['/login']);
  }
}
