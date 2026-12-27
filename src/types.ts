export interface Person {
  id: string;
  name: string;
  group: number;
  status: string; // 'active' | 'inactive' | 'unavailable'
  noThursday: boolean;
  mic: boolean;
  audio: boolean;
  video: boolean;
  platform: boolean;
  gate: boolean;
  remarks: string;
  allowDuplicate: boolean;
  ignoreMeetingConflict: boolean;
  neverAutoAssign: boolean;
  assignmentPriority: string;
  avatarUpdatedAt: string | null;
  customDepartmentIds: string[];
}

export interface Slot {
  key: string;
  label: string;
  personId: string | null;
  name: string | null;
  department: string;
  backup: boolean;
  locked: boolean;
}

export interface Meeting {
  date: string; // YYYY-MM-DD
  type: string;
  time: string; // HH:mm
  slots: Slot[];
  eligibleGroups: number[] | null;
  displayLabel: string | null;
  dayOfWeek: number | null; // 1=Mon ... 7=Sun
}

export interface UserInfo {
  id: string;
  username: string;
  displayName: string;
  role: string; // 'admin' | 'assistant' | 'viewer'
  permissions: string;
}

export interface WorkspaceSettings {
  name: string;
  thursday: string;
  saturday: string;
  sunday: string;
}

export interface ScheduleData {
  people: Person[];
  meetings: Meeting[];
  settings: WorkspaceSettings;
}

export interface ManagedUser {
  id: string;
  username: string;
  displayName: string;
  role: string;
  active: boolean;
  hasAvatar: boolean;
  avatarUpdatedAt: string;
  permissions: string;
}

export interface TaskReview {
  date: string;
  type: string;
  department: string;
  slotKey: string;
  personId: string;
  personName: string;
  status: string; // 'completed' | 'not_completed' | 'excused'
  note: string;
}

export interface LocalAssignmentRole {
  id: string;
  label: string;
  backup: boolean;
  active: boolean;
}

export interface LocalDepartment {
  id: string;
  label: string;
  roles: LocalAssignmentRole[];
  active: boolean;
}

export interface LocalMeetingRule {
  id: string;
  label: string;
  dayOfWeek: number; // 1=Mon ... 7=Sun
  time: string; // HH:mm
  eligibleGroups: number[];
  active: boolean;
}

export interface LocalWorkspaceConfig {
  groupCount: number;
  departments: LocalDepartment[];
  meetings: LocalMeetingRule[];
}

export interface AutoBackupInfo {
  enabled: boolean;
  folderName: string | null;
  lastSaved: string | null;
  error: string | null;
}

export type AppPage =
  | 'Home'
  | 'Schedule Calendar'
  | 'Manage Schedule'
  | 'People Directory'
  | 'Reports'
  | 'Task Review'
  | 'Top Performers'
  | 'Export Studio'
  | 'Settings & Accounts';

export const APP_VERSION = '1.0.82';
export const REPOSITORY_URL = 'https://github.com/charledave2/jw-task-scheduler-android';

export const ACCOUNT_PAGES: AppPage[] = [
  'Home',
  'Schedule Calendar',
  'Manage Schedule',
  'People Directory',
  'Reports',
  'Task Review',
  'Export Studio',
  'Settings & Accounts',
];
