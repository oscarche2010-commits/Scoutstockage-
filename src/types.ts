import { Timestamp } from 'firebase/firestore';

export type ItemCondition = 'good' | 'defective';

export interface Item {
  id: string;
  name: string;
  category: string;
  groupId: string;
  condition: ItemCondition;
  defectDescription?: string;
  maintenanceSeverity?: number; // 1 (Low) to 5 (Critical)
  isBorrowable: boolean;
  description?: string;
  reportedBy?: string;
  reporterName?: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

export interface Category {
  id: string;
  name: string;
}

export type EventType = 'meeting' | 'outing' | 'camp' | 'other';

export interface ScoutEvent {
  id: string;
  title: string;
  description?: string;
  startDate: Timestamp;
  endDate: Timestamp;
  type: EventType;
  unit: string;
  groupId: string;
  location?: string;
  assignedItemIds?: string[];
  contactIds?: string[];
  status: 'pending' | 'accepted' | 'rejected';
  requestedBy?: string;
  createdAt: Timestamp;
}

export interface UnitConfig {
  name: string;
  color: string;
}

export type UserRole = 'manager' | 'chef';

export type NotificationType = 'event_request' | 'event_status' | 'maintenance_alert';

export interface AppNotification {
  id: string;
  userId: string; // Target user
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  relatedId?: string; // Event ID or Item ID
  createdAt: Timestamp;
}

export interface UserProfile {
  id: string;
  role: UserRole;
  displayName: string;
  firstName?: string;
  lastName?: string;
  position?: string; // Custom role/function (e.g. "Trésorier", "Chef d'unité")
  email?: string;
  groupId: string;
  groupName: string;
  department?: string;
  territory?: string;
  location?: string;
  address?: string;
  memberCount?: number;
  units?: UnitConfig[];
  updatedAt: Timestamp;
}

export interface Group {
  id: string;
  name: string;
  accessCode: string;
  managerId: string;
  department?: string;
  territory?: string;
  location?: string;
  address?: string;
  memberCount?: number;
  units: UnitConfig[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}
