import { Component, OnInit, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { DataService } from '../../services/data';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-lost-items',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './lost-items.html',
  styleUrls: ['./lost-items.css'],
})
export class LostItems implements OnInit {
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

  claim: any = this.resetClaim();

  ngOnInit(): void {
    if (!this.isBrowser) return;
    const sessionStr = localStorage.getItem('sessionUser');
    if (!sessionStr) {
      this.router.navigate(['/login']);
      return;
    }
    const sessionUser = JSON.parse(sessionStr);
    this.email = sessionUser.email;
    this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    this.welcomeName =
      localStorage.getItem('welcomeName') || sessionUser.name || this.email.split('@')[0];
  }

  toggleSidebar() {
    this.hideSidebar = !this.hideSidebar;
  }

  resetClaim() {
    return {
      itemName: '',
      ownerName: '',
      location: '',
      date: '',
      description: '',
      proofImage: null,
    };
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.claim.proofImage = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  submitClaim() {
    if (!this.claim.itemName || !this.claim.ownerName || !this.claim.description) {
      alert('Please fill in all required fields (*).');
      return;
    }

    this.loading = true;

    // localStorage record (for real-time UI)
    const localRecord = {
      name: this.claim.itemName,
      category: 'Claims',
      location: this.claim.location || 'Unknown',
      date: this.claim.date || new Date().toISOString(),
      status: 'pending',
      reportedBy: this.email,
      claimantName: this.claim.ownerName,
      description: this.claim.description,
      photo: this.claim.proofImage,
      type: 'claim_request',
    };

    // ── Try backend first ──────────────────────────────────────
    this.apiService
      .createClaim({
        item_name: this.claim.itemName,
        item_type: 'found',
        claimant_name: this.claim.ownerName,
        location: this.claim.location || '',
        claim_date: this.claim.date || null,
        description: this.claim.description,
        proof_image: this.claim.proofImage || '',
      })
      .subscribe({
        next: () => {
          this.loading = false;
          this.syncClaimToLocalStorage(localRecord);
          this.afterSubmit();
        },
        error: () => {
          // Fallback: localStorage only
          this.loading = false;
          this.syncClaimToLocalStorage(localRecord);
          this.dataService.addNotification({
            message: `📄 New claim request for "${localRecord.name}" by ${this.email}`,
            status: 'pending',
            time: 'Just now',
            type: 'claims',
          });
          this.afterSubmit();
        },
      });
  }

  private syncClaimToLocalStorage(record: any): void {
    if (!this.isBrowser) return;
    const claims = JSON.parse(localStorage.getItem('claims') || '[]');
    claims.unshift(record);
    localStorage.setItem('claims', JSON.stringify(claims));
  }

  private afterSubmit(): void {
    alert('Claim Request submitted successfully! The Admin will review your proof.');
    this.claim = this.resetClaim();
    this.router.navigate(['/dashboard']);
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('sessionUser');
    localStorage.removeItem('role');
    this.router.navigate(['/login']);
  }
}
