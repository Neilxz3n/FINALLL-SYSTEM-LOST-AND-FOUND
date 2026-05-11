import { Component, OnInit, OnDestroy, HostListener, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { forkJoin } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { DataService } from '../../services/data';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css'],
})
export class DashboardComponent implements OnInit, OnDestroy {
  private pollInterval: any;
  private isBrowser: boolean;

  constructor(
    private router: Router,
    private dataService: DataService,
    private apiService: ApiService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  welcomeName: string = '';
  email: string = '';
  profileImage: string = '';
  showProfile: boolean = false;

  items: any[] = [];
  filteredItems: any[] = [];
  myClaims: any[] = []; // user's own claim requests with live status
  myReports: any[] = []; // user's own submitted reports with live status

  selectedCategory: string = '';
  selectedLocation: string = '';
  selectedStatus: string = '';
  searchText: string = '';

  itemsPerPage = 10;
  currentPage = 1;
  hideSidebar: boolean = false;

  // ── Real-time listener ──────────────────────────────────────────
  // Fires when ANY other tab writes to localStorage (admin approves a claim,
  // etc.).  We watch all three keys so no update is ever missed.
  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (!this.isBrowser) return;
    // 'status_updated_at' is written by the admin panel AFTER the backend PATCH
    // succeeds.  This is the definitive signal: the DB is committed, so fetching
    // from the API now returns the correct status.
    if (event.key === 'status_updated_at') {
      this.loadDashboardData(); // re-fetches approved items for Recent Reports
      this.loadMyReports(); // updates My Report Items status badges
      this.loadMyClaims(); // updates My Claim Requests status badges
      return;
    }

    if (event.key === 'reports') {
      // This fires from the optimistic localStorage update (before PATCH).
      // We still reload so the UI is fast, but we also wait for 'status_updated_at'
      // to get the authoritative API version.
      this.loadMyReports();
    }
    if (event.key === 'claims') {
      this.loadMyClaims();
    }
    if (event.key === 'notifications') {
      this.loadMyClaims();
      this.loadMyReports();
    }
    if (event.key === `profileImage_${this.email}`) {
      this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    }
  }

  ngOnInit() {
    if (!this.isBrowser) return;
    const sessionStr = localStorage.getItem('sessionUser');
    if (!sessionStr) {
      this.router.navigate(['/login']);
      return;
    }
    const sessionUser = JSON.parse(sessionStr);
    this.email = sessionUser.email;
    this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    this.welcomeName = localStorage.getItem('welcomeName') || sessionUser.name || 'User';

    this.loadDashboardData();
    this.loadMyClaims();
    this.loadMyReports();

    // Poll every 10 s so status updates are reflected even when admin
    // and user are in the same browser tab (storage events don't fire in-tab)
    this.pollInterval = setInterval(() => {
      this.loadMyClaims();
      this.loadMyReports();
      this.loadDashboardData();
    }, 10000);
  }

  ngOnDestroy() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  // ── Load user's own claim requests ────────────────────────────────
  loadMyClaims(): void {
    if (!this.isBrowser) return;
    const all: any[] = JSON.parse(localStorage.getItem('claims') || '[]');
    this.myClaims = all
      .filter((c) => c.reportedBy === this.email)
      .map((c) => ({ ...c, statusClass: (c.status || 'pending').toLowerCase() }));
  }

  // ── Load user's own submitted reports (found/lost) ─────────────────
  loadMyReports(): void {
    if (!this.isBrowser) return;
    // STEP 1 — Show localStorage data immediately.
    // localStorage is updated optimistically by applyStatusUpdate() the moment
    // the admin clicks Approve/Reject, so this always reflects the latest state
    // regardless of whether the backend PATCH has completed yet.
    this.loadMyReportsFromStorage();

    // STEP 2 — Overlay with confirmed API data.
    // Once the PATCH succeeds the API returns the committed status.
    // We merge instead of replace so localStorage-only items (no DB id) stay.
    this.apiService.getFoundItems().subscribe({
      next: (res: any) => {
        if (!res.success || !res.data) return;

        const apiItems = res.data
          .filter(
            (item: any) =>
              item.reporter_email === this.email ||
              item.reporter_email?.toLowerCase() === this.email?.toLowerCase(),
          )
          .map((item: any) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            location: item.location,
            date: item.date,
            status: item.status,
            photo: item.photo || 'assets/images/lost-found.png',
            type: 'found',
            reportedBy: item.reporter_email,
            statusClass: (item.status || 'pending').toLowerCase(),
          }));

        if (apiItems.length === 0) return; // no API items — keep localStorage data

        // Keep any localStorage-only items (not yet in MySQL)
        const apiIds = new Set(apiItems.map((a: any) => a.id));
        const localOnly = this.myReports.filter((r: any) => r.id && !apiIds.has(r.id));

        this.myReports = [...apiItems, ...localOnly];

        // Patch localStorage so subsequent reads have correct statuses
        this.patchLocalStorageStatuses(apiItems);
      },
      // error: keep the localStorage data already shown in step 1
    });
  }

  /** Update only the status fields in localStorage for items returned by the API. */
  private patchLocalStorageStatuses(apiItems: any[]): void {
    if (!this.isBrowser) return;
    const all: any[] = JSON.parse(localStorage.getItem('reports') || '[]');
    let changed = false;
    const updated = all.map((r: any) => {
      const api = apiItems.find((a: any) => a.id && a.id === r.id);
      if (api && api.status !== r.status) {
        changed = true;
        return { ...r, status: api.status };
      }
      return r;
    });
    if (changed) localStorage.setItem('reports', JSON.stringify(updated));
  }

  private loadMyReportsFromStorage(): void {
    if (!this.isBrowser) return;
    const all: any[] = JSON.parse(localStorage.getItem('reports') || '[]');
    this.myReports = all
      .filter((r) => r.reportedBy === this.email || r.reportedBy === this.email?.toLowerCase())
      .map((r) => ({ ...r, statusClass: (r.status || 'pending').toLowerCase() }));
  }

  // Statuses visible on the public Recent Reports board.
  // Pending and rejected reports are hidden until admin approves them.
  private readonly PUBLIC_STATUSES = ['approved', 'unclaimed', 'claimed'];

  loadDashboardData() {
    // Fetch BOTH found and lost items so all approved reports are visible.
    // Public board shows only admin-approved statuses (pending/rejected stay hidden).
    forkJoin({
      found: this.apiService.getFoundItems(),
      lost: this.apiService.getLostItems(),
    }).subscribe({
      next: ({ found, lost }: any) => {
        const mapItem = (item: any, type: string) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          location: item.location,
          status: item.status,
          date: item.date,
          description: item.description,
          photo: item.photo || 'assets/images/lost-found.png',
          reportedBy: item.reporter_email || item.reported_by,
          type,
        });

        const foundItems =
          found?.success && found?.data ? found.data.map((i: any) => mapItem(i, 'found')) : [];

        const lostItems =
          lost?.success && lost?.data ? lost.data.map((i: any) => mapItem(i, 'lost')) : [];

        const allItems = [...foundItems, ...lostItems].sort(
          (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
        );

        // Sync ALL items to localStorage (admin panel needs the full list)
        if (this.isBrowser) {
          localStorage.setItem('reports', JSON.stringify(allItems));
        }

        // Public board: only show items the admin has verified
        const publicItems = allItems.filter((i: any) =>
          this.PUBLIC_STATUSES.includes((i.status || '').toLowerCase()),
        );
        this.processItems(publicItems);
      },
      error: () => {
        // Fallback: localStorage — filter to approved/unclaimed/claimed only
        const all = this.dataService.getItems();
        const publicItems = all.filter((i: any) =>
          this.PUBLIC_STATUSES.includes((i.status || '').toLowerCase()),
        );
        this.processItems(publicItems);
      },
    });
  }

  processItems(rawItems: any[]) {
    this.items = rawItems.map((item: any) => {
      if (item.category === 'Electronics') item.category = 'Gadgets';
      if (!item.reportedBy) item.reportedBy = 'user@gmail.com';

      // Image mapping for well-known items
      if (item.photo && item.photo.startsWith('data:image')) {
        // keep base64 as-is
      } else if (item.photo && item.photo.startsWith('http')) {
        // keep URL as-is
      } else if (item.name?.toLowerCase().includes('iphone'))
        item.photo = 'assets/images/iphone12.jpg';
      else if (item.name?.toLowerCase().includes('set of keys'))
        item.photo = 'assets/images/setofkeys.jpg';
      else if (item.name?.toLowerCase().includes('wallet')) item.photo = 'assets/images/wallet.jpg';
      else if (item.name?.toLowerCase().includes('ring')) item.photo = 'assets/images/goldring.jpg';
      else if (item.name?.toLowerCase().includes('backpack'))
        item.photo = 'assets/images/blackbackpack.jpg';
      else if (item.name?.toLowerCase().includes('car keys'))
        item.photo = 'assets/images/carkey.jpg';
      else if (item.name?.toLowerCase().includes('nokia'))
        item.photo = 'assets/images/nokiaphone.jpg';
      else if (item.name?.toLowerCase().includes('laptop')) item.photo = 'assets/images/laptop.jpg';
      else item.photo = 'assets/images/lost-found.png';

      return item;
    });
    this.applyFilters();
  }

  applyFilters() {
    this.filteredItems = this.items.filter((item) => {
      const matchCategory = this.selectedCategory ? item.category === this.selectedCategory : true;
      const matchLocation = this.selectedLocation ? item.location === this.selectedLocation : true;
      const matchStatus = this.selectedStatus ? item.status === this.selectedStatus : true;
      const matchSearch = this.searchText
        ? item.name.toLowerCase().includes(this.searchText.toLowerCase())
        : true;
      return matchCategory && matchLocation && matchStatus && matchSearch;
    });
    this.currentPage = 1;
  }

  get paginatedItems() {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    return this.filteredItems.slice(start, start + this.itemsPerPage);
  }

  nextPage() {
    if (this.currentPage * this.itemsPerPage < this.filteredItems.length) this.currentPage++;
  }
  prevPage() {
    if (this.currentPage > 1) this.currentPage--;
  }

  toggleProfile() {
    this.showProfile = !this.showProfile;
  }
  toggleSidebar() {
    this.hideSidebar = !this.hideSidebar;
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('sessionUser');
    localStorage.removeItem('welcomeName');
    localStorage.removeItem('role');
    this.router.navigate(['/login']);
  }
}
