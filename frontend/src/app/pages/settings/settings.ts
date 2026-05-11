import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './settings.html',
  styleUrls: ['./settings.css'],
})
export class SettingsComponent {
  private isBrowser: boolean;

  constructor(
    private router: Router,
    private apiService: ApiService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
    this.loadUserData();
  }

  welcomeName: string = '';
  email: string = '';
  profileImage: string = '';
  hideSidebar: boolean = false;
  darkMode: boolean = true;
  notificationsEnabled: boolean = true;
  emailAlerts: boolean = false;

  currentPassword: string = '';
  newPassword: string = '';
  confirmPassword: string = '';
  showCurrentPwd = false;
  showNewPwd = false;
  showConfirmPwd = false;

  loadUserData() {
    if (!this.isBrowser) return;
    const sessionUserStr = localStorage.getItem('sessionUser');
    if (sessionUserStr) {
      const sessionUser = JSON.parse(sessionUserStr);
      this.email = sessionUser.email;
      this.welcomeName =
        localStorage.getItem('welcomeName') || sessionUser.name || this.email.split('@')[0];
      this.profileImage = localStorage.getItem(`profileImage_${this.email}`) || '';
    } else {
      this.router.navigate(['/login']);
    }
  }

  toggleSidebar() {
    this.hideSidebar = !this.hideSidebar;
  }

  // ── Save Profile ───────────────────────────────────────────────
  saveProfile() {
    // Try backend first
    this.apiService.updateProfile({ name: this.welcomeName }).subscribe({
      next: () => {
        this.updateLocalProfile();
        alert('Profile updated successfully');
      },
      error: () => {
        // Fallback: localStorage only
        this.updateLocalProfile();
        alert('Profile updated successfully');
      },
    });
  }

  private updateLocalProfile(): void {
    if (!this.isBrowser) return;
    localStorage.setItem('welcomeName', this.welcomeName);
    const sessionUserStr = localStorage.getItem('sessionUser');
    if (sessionUserStr) {
      const sessionUser = JSON.parse(sessionUserStr);
      sessionUser.name = this.welcomeName;
      localStorage.setItem('sessionUser', JSON.stringify(sessionUser));

      const users = JSON.parse(localStorage.getItem('users') || '[]');
      const idx = users.findIndex((u: any) => u.email === sessionUser.email);
      if (idx !== -1) {
        users[idx].name = this.welcomeName;
        localStorage.setItem('users', JSON.stringify(users));
      }
    }
  }

  // ── Profile Image Upload ───────────────────────────────────────
  onProfileImageSelected(event: any) {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.profileImage = e.target.result;
      if (this.email && this.isBrowser) {
        localStorage.setItem(`profileImage_${this.email}`, this.profileImage);
        // Also sync to backend
        this.apiService
          .updateProfile({
            name: this.welcomeName,
            profile_image: this.profileImage,
          })
          .subscribe({ error: () => {} }); // fire-and-forget
        alert('Profile picture updated successfully');
      }
    };
    reader.readAsDataURL(file);
  }

  // ── Change Password ───────────────────────────────────────────
  updatePassword() {
    if (!this.currentPassword || !this.newPassword || !this.confirmPassword) {
      alert('Please fill all password fields');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      alert('New password and Confirm password do not match!');
      return;
    }
    if (this.newPassword.length < 6) {
      alert('New password must be at least 6 characters!');
      return;
    }

    const token = this.isBrowser ? localStorage.getItem('token') : null;
    const isRealToken =
      token &&
      !token.includes('google-local') &&
      !token.includes('offline') &&
      token.split('.').length === 3;

    if (isRealToken) {
      // ── Backend password change ──────────────────────────────
      this.apiService.changePassword(this.currentPassword, this.newPassword).subscribe({
        next: () => {
          this.updateLocalStoragePassword();
          alert('Password updated successfully!');
          this.clearPasswordFields();
        },
        error: (err) => {
          alert(
            err.error?.message || 'Failed to update password. Please check your current password.',
          );
        },
      });
    } else {
      // ── LocalStorage fallback (plain-text comparison) ────────
      if (!this.isBrowser) return;
      const sessionUserStr = localStorage.getItem('sessionUser');
      if (!sessionUserStr) {
        alert('No user logged in.');
        return;
      }
      const sessionUser = JSON.parse(sessionUserStr);
      if (this.currentPassword !== sessionUser.password) {
        alert('Incorrect current password!');
        return;
      }
      this.updateLocalStoragePassword();
      alert('Password updated successfully!');
      this.clearPasswordFields();
    }
  }

  private updateLocalStoragePassword(): void {
    if (!this.isBrowser) return;
    const sessionUserStr = localStorage.getItem('sessionUser');
    if (!sessionUserStr) return;
    const sessionUser = JSON.parse(sessionUserStr);
    sessionUser.password = this.newPassword;
    localStorage.setItem('sessionUser', JSON.stringify(sessionUser));
    const users = JSON.parse(localStorage.getItem('users') || '[]');
    const idx = users.findIndex((u: any) => u.email === sessionUser.email);
    if (idx !== -1) {
      users[idx].password = this.newPassword;
      localStorage.setItem('users', JSON.stringify(users));
    }
  }

  private clearPasswordFields(): void {
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmPassword = '';
  }

  setDarkMode() {
    this.darkMode = true;
    if (this.isBrowser) document.body.style.background = '#0f172a';
  }
  setLightMode() {
    this.darkMode = false;
    if (this.isBrowser) document.body.style.background = '#f4f6fb';
  }

  logout() {
    if (!this.isBrowser) return;
    localStorage.removeItem('sessionUser');
    localStorage.removeItem('role');
    this.router.navigate(['/login']);
  }
}
