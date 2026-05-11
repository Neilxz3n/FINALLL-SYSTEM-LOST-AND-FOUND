import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class DataService {
  private isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);

    if (!this.isBrowser) return; // Skip localStorage during SSR

    // Initial data setup
    const defaultItems = [
      { photo: 'assets/images/iphone12.jpg', name: 'iPhone 12', category: 'Gadgets', location: 'Villanueva', status: 'unclaimed', date: '2025-04-20', type: 'found', description: 'Blue iPhone 12', reportedBy: 'user@gmail.com' },
      { photo: 'assets/images/setofkeys.jpg', name: 'Set of Keys', category: 'Accessories', location: 'Cagayan de Oro', status: 'claimed', date: '2025-04-18', type: 'found', description: 'Car keys with black holder', reportedBy: 'user@gmail.com' },
      { photo: 'assets/images/wallet.jpg', name: 'Wallet', category: 'Accessories', location: 'Villanueva', status: 'unclaimed', date: '2025-04-15', type: 'found', description: 'Black leather wallet', reportedBy: 'user@gmail.com' },
      { photo: 'assets/images/goldring.jpg', name: 'Gold Ring', category: 'Accessories', location: 'Jasaan', status: 'pending', date: '2025-04-21', type: 'lost', description: 'Gold wedding ring', reportedBy: 'user@gmail.com' },
      { photo: 'assets/images/laptop.jpg', name: 'Laptop', category: 'Gadgets', location: 'Villanueva', status: 'pending', date: '2025-04-27', type: 'lost', description: 'HP Laptop', reportedBy: 'user@gmail.com' }
    ];

    if (!localStorage.getItem('reports')) {
      localStorage.setItem('reports', JSON.stringify(defaultItems));
    }

    if (!localStorage.getItem('notifications')) {
      const defaultNotifs = [
        { message: 'Mark Davies claimed "iPhone 12"', status: 'pending', time: '2 mins ago', read: false, type: 'claims' },
        { message: 'Anna Garcia claim was approved', status: 'success', time: '10 mins ago', read: false, type: 'claims' }
      ];
      localStorage.setItem('notifications', JSON.stringify(defaultNotifs));
    }
  }

  getItems() {
    return JSON.parse(localStorage.getItem('reports') || '[]');
  }

  addItem(item: any) {
    const items = this.getItems();
    items.unshift(item);
    localStorage.setItem('reports', JSON.stringify(items));
  }

  updateItem(updatedItem: any) {
    const items = this.getItems();
    const index = items.findIndex((i: any) => 
      i.name === updatedItem.name && i.reportedBy === updatedItem.reportedBy
    );
    if (index !== -1) {
      items[index] = updatedItem;
      localStorage.setItem('reports', JSON.stringify(items));
    }
  }

  deleteItem(itemToDelete: any) {
    const items = this.getItems();
    const filtered = items.filter((i: any) => 
      !(i.name === itemToDelete.name && i.reportedBy === itemToDelete.reportedBy && i.description === itemToDelete.description)
    );
    localStorage.setItem('reports', JSON.stringify(filtered));
  }

  getNotifications() {
    return JSON.parse(localStorage.getItem('notifications') || '[]');
  }

  addNotification(notification: any) {
    const notifs = this.getNotifications();
    notifs.unshift({ ...notification, read: false });
    localStorage.setItem('notifications', JSON.stringify(notifs));
  }
}