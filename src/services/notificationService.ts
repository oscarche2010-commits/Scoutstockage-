import { 
  addDoc, 
  collection, 
  serverTimestamp, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc,
  orderBy,
  limit,
  getDocs
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';

export enum NotificationType {
  EVENT_ACCEPTED = 'event_accepted',
  EVENT_REJECTED = 'event_rejected',
  EVENT_REQUESTED = 'event_requested',
  EVENT_DELETED = 'event_deleted',
  ITEM_DEFECTIVE = 'item_defective',
  ITEM_REPAIRED = 'item_repaired',
  ITEM_ADDED = 'item_added',
  ITEM_UPDATED = 'item_updated',
  ITEM_DELETED = 'item_deleted',
  CATEGORY_ADDED = 'category_added',
  CATEGORY_DELETED = 'category_deleted',
  INFO = 'info'
}

export interface Notification {
  id: string;
  userId: string;
  groupId: string;
  title: string;
  message: string;
  type: NotificationType;
  createdAt: any;
  read: boolean;
  link?: string;
}

export const notificationService = {
  async send({
    userId,
    groupId,
    title,
    message,
    type,
    link
  }: Omit<Notification, 'id' | 'createdAt' | 'read'>) {
    try {
      await addDoc(collection(db, 'notifications'), {
        userId,
        groupId,
        title,
        message,
        type,
        link: link || '',
        read: false,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'notifications');
    }
  },

  async notifyManagers(groupId: string, title: string, message: string, type: NotificationType, link?: string) {
    try {
      // Find all managers in this group
      const q = query(
        collection(db, 'userProfiles'), 
        where('groupId', '==', groupId),
        where('role', '==', 'manager')
      );
      const snap = await getDocs(q); // I'll need to import getDocs
      
      const promises = snap.docs.map(docSnap => 
        this.send({
          userId: docSnap.id,
          groupId,
          title,
          message,
          type,
          link
        })
      );
      await Promise.all(promises);
    } catch (error) {
      console.error('Error notifying managers:', error);
    }
  },

  subscribe(userId: string, callback: (notifications: Notification[]) => void) {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    return onSnapshot(q, (snap) => {
      const notifications = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as Notification[];
      callback(notifications);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'notifications');
    });
  },

  async markAsRead(notificationId: string) {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), {
        read: true
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
    }
  },

  async markAllAsRead(userId: string, notifications: Notification[]) {
    try {
      const unread = notifications.filter(n => !n.read);
      const promises = unread.map(n => this.markAsRead(n.id));
      await Promise.all(promises);
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  },

  async delete(notificationId: string) {
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
    }
  }
};
