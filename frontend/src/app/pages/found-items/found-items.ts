import { Component, OnInit, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { DataService } from '../../services/data';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-found-items',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './found-items.html',
  styleUrls: ['./found-items.css'],
})
export class FoundItemsComponent implements OnInit {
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
  hideSidebar: boolean = false;
  loading: boolean = false;

  successMsg: string = '';
  errorMsg: string = '';

  item: any = this.resetItem();
  previewImage: string | ArrayBuffer | null = null;

  ngOnInit() {
    if (!this.isBrowser) return;
    const sessionStr = localStorage.getItem('sessionUser');
    if (!sessionStr) {
      this.router.navigate(['/login']);
    } else {
      const sessionUser = JSON.parse(sessionStr);
      this.email = sessionUser.email;
      this.welcomeName =
        localStorage.getItem('welcomeName') || sessionUser.name || this.email.split('@')[0];
      this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    }
  }

  toggleSidebar() {
    this.hideSidebar = !this.hideSidebar;
  }

  resetItem() {
    return {
      photo: '',
      name: '',
      category: '',
      location: '',
      status: 'pending',
      date: '',
      type: 'found',
      description: '',
      reportedBy: '',
    };
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.errorMsg = 'Please select an image file only!';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.errorMsg = 'Image file must be smaller than 5MB.';
      return;
    }
    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.previewImage = e.target.result;
      this.item.photo = e.target.result;
      this.errorMsg = '';
    };
    reader.readAsDataURL(file);
  }

  clearImage() {
    this.previewImage = null;
    this.item.photo = '';
  }

  addItem() {
    this.successMsg = '';
    this.errorMsg = '';

    if (!this.item.name || !this.item.category || !this.item.location || !this.item.date) {
      this.errorMsg = 'Please complete all required fields: Name, Category, Location, and Date.';
      return;
    }

    if (!this.email) {
      this.errorMsg = 'You must be logged in to submit a report.';
      return;
    }

    this.loading = true;

    // Preserve the actual type ('found' or 'lost') the user selected
    const itemType = this.item.type === 'lost' ? 'lost' : 'found';

    // Local record for the reports localStorage
    const reportItem = {
      ...this.item,
      photo: this.item.photo || '',
      reportedBy: this.email,
      status: 'pending',
      date: this.item.date,
      type: itemType,
    };

    const payload = {
      name: this.item.name.trim(),
      category: this.item.category,
      location: this.item.location.trim(),
      date: this.item.date,
      description: (this.item.description || '').trim(),
      photo: this.item.photo || '',
    };

    // Route to the correct backend table based on what the user selected:
    // 'lost'  → POST /api/lost-items   (lost_items table)
    // 'found' → POST /api/found-items  (found_items table)
    const apiCall =
      itemType === 'lost'
        ? this.apiService.createLostItem(payload)
        : this.apiService.createFoundItem(payload);

    apiCall.subscribe({
      next: (res: any) => {
        this.loading = false;
        // Attach the returned DB id to the local record so admin can update it
        if (res?.id) reportItem.id = res.id;
        this.syncToLocalStorage(reportItem);
        this.successMsg = `✅ Your ${itemType === 'found' ? 'found' : 'lost'} item report for "${this.item.name}" was submitted! The admin will review it shortly.`;
        this.item = this.resetItem();
        this.previewImage = null;
        // Redirect after 2 seconds so user sees the message
        setTimeout(() => this.router.navigate(['/dashboard']), 2000);
      },
      error: (err: any) => {
        this.loading = false;
        const serverMsg = err?.error?.message;
        if (serverMsg) {
          // Backend returned a meaningful error (e.g. validation failure)
          this.errorMsg = serverMsg;
        } else {
          // Backend unreachable — save to localStorage only
          this.syncToLocalStorage(reportItem);
          this.dataService.addNotification({
            message: `New Report Submitted: ${this.item.name}`,
            status: 'pending',
            time: 'Just now',
            type: itemType,
          });
          this.successMsg = `✅ Report submitted offline. It will sync when the server is back online.`;
          this.item = this.resetItem();
          this.previewImage = null;
          setTimeout(() => this.router.navigate(['/dashboard']), 2000);
        }
      },
    });
  }

  private syncToLocalStorage(item: any): void {
    if (!this.isBrowser) return;
    const reports = JSON.parse(localStorage.getItem('reports') || '[]');
    reports.unshift(item);
    localStorage.setItem('reports', JSON.stringify(reports));
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('sessionUser');
    localStorage.removeItem('role');
    this.router.navigate(['/login']);
  }
}
