import {
  LocalAssignmentRole,
  LocalDepartment,
  LocalMeetingRule,
  LocalWorkspaceConfig,
  ManagedUser,
  Meeting,
  Person,
  ScheduleData,
  Slot,
  TaskReview,
  UserInfo,
  WorkspaceSettings,
} from './types';
import { buildTaskReviewNote } from './utils';

const API_BASE = 'https://congregation-scheduler-pro.pages.dev/';
const TOKEN_KEY = 'jw-task-scheduler.session.v1';

interface StoredSession {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserInfo | null;
}

export class ApiException extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

export class SessionExpiredException extends ApiException {
  constructor() {
    super(401, 'Your session has expired. Please sign in again.');
  }
}

function readSession(): StoredSession {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return { accessToken: null, refreshToken: null, user: null };
    return JSON.parse(raw) as StoredSession;
  } catch {
    return { accessToken: null, refreshToken: null, user: null };
  }
}

function writeSession(session: StoredSession) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
}

function parseUser(u: Record<string, unknown>): UserInfo {
  return {
    id: String(u.id ?? ''),
    username: String(u.username ?? ''),
    displayName: String(u.display_name ?? ''),
    role: String(u.role ?? 'viewer'),
    permissions: String(u.permissions_json ?? '{}'),
  };
}

function parseWorkspaceConfig(value: Record<string, unknown>): LocalWorkspaceConfig {
  const deptRows = Array.isArray(value.departments) ? value.departments : [];
  const meetingRows = Array.isArray(value.meetings) ? value.meetings : [];
  const departments: LocalDepartment[] = deptRows.map((row: Record<string, unknown>) => ({
    id: String(row.id ?? ''),
    label: String(row.label ?? ''),
    active: row.active !== false,
    roles: (Array.isArray(row.roles) ? row.roles : []).map((r: Record<string, unknown>): LocalAssignmentRole => ({
      id: String(r.id ?? ''),
      label: String(r.label ?? ''),
      backup: Boolean(r.backup),
      active: r.active !== false,
    })),
  }));
  const meetings: LocalMeetingRule[] = meetingRows.map((row: Record<string, unknown>) => ({
    id: String(row.id ?? ''),
    label: String(row.label ?? ''),
    dayOfWeek: Number(row.dayOfWeek ?? 1),
    time: String(row.time ?? '09:00'),
    eligibleGroups: Array.isArray(row.eligibleGroups) ? row.eligibleGroups.map(Number) : [],
    active: row.active !== false,
  }));
  return {
    groupCount: Number(value.groupCount ?? 9),
    departments,
    meetings,
  };
}

function personPayload(person: Person) {
  return {
    name: person.name.trim(),
    group_number: person.group,
    status: person.status,
    no_thursday: person.noThursday,
    remarks: person.remarks,
    role_mic: person.mic,
    role_audio: person.audio,
    role_video: person.video,
    role_attendant: person.platform,
    role_gate: person.gate,
    allow_duplicate: person.allowDuplicate,
    ignore_meeting_conflict: person.ignoreMeetingConflict,
    never_auto_assign: person.neverAutoAssign,
    assignment_priority: person.assignmentPriority,
    custom_department_ids: person.customDepartmentIds,
  };
}

export class ApiClient {
  private refreshPromise: Promise<string> | null = null;

  hasSession(): boolean {
    const s = readSession();
    return Boolean(s.accessToken || s.refreshToken);
  }

  cachedUser(): UserInfo | null {
    return readSession().user;
  }

  private async raw(path: string, method = 'GET', body?: unknown, bearer?: string | null): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Cache-Control': 'no-cache, no-store',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json; charset=utf-8';
    if (bearer) headers.Authorization = `Bearer ${bearer}`;

    let res: Response;
    try {
      res = await fetch(API_BASE + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiException(0, 'Could not reach the shared workspace service. Check your connection or CORS settings.');
    }

    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: 'The server returned an invalid response.' };
    }
    if (!res.ok) {
      throw new ApiException(res.status, String(json.error ?? `Request failed (${res.status}).`));
    }
    return json;
  }

  private async refreshAccess(): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = (async () => {
      const s = readSession();
      if (!s.refreshToken) throw new SessionExpiredException();
      try {
        const data = await this.raw('api/auth/mobile-refresh', 'POST', { refresh_token: s.refreshToken });
        const accessToken = String(data.access_token);
        const refreshToken = String(data.refresh_token);
        writeSession({ ...s, accessToken, refreshToken });
        return accessToken;
      } catch (e) {
        if (e instanceof ApiException && e.code === 401) {
          clearSession();
          throw new SessionExpiredException();
        }
        throw e;
      } finally {
        this.refreshPromise = null;
      }
    })();
    return this.refreshPromise;
  }

  private async request(path: string, method = 'GET', body?: unknown): Promise<Record<string, unknown>> {
    const s = readSession();
    const token = s.accessToken || (await this.refreshAccess());
    try {
      return await this.raw(path, method, body, token);
    } catch (e) {
      if (e instanceof ApiException && e.code === 401) {
        const nextToken = await this.refreshAccess();
        return this.raw(path, method, body, nextToken);
      }
      throw e;
    }
  }

  async login(username: string, password: string): Promise<UserInfo> {
    const data = await this.raw('api/auth/mobile-login', 'POST', { username, password });
    const user = parseUser(data.user as Record<string, unknown>);
    writeSession({
      accessToken: String(data.access_token),
      refreshToken: String(data.refresh_token),
      user,
    });
    return user;
  }

  logout() {
    clearSession();
  }

  async getMe(): Promise<UserInfo> {
    const data = await this.request('api/auth/me');
    const user = parseUser(data.user as Record<string, unknown>);
    const s = readSession();
    writeSession({ ...s, user });
    return user;
  }

  async loadWorkspaceConfig(): Promise<LocalWorkspaceConfig> {
    const data = await this.request('api/workspace/config');
    return parseWorkspaceConfig((data.config ?? {}) as Record<string, unknown>);
  }

  async saveWorkspaceConfig(config: LocalWorkspaceConfig): Promise<LocalWorkspaceConfig> {
    const data = await this.request('api/workspace/config', 'PUT', { config });
    return parseWorkspaceConfig((data.config ?? {}) as Record<string, unknown>);
  }

  async loadSchedule(month: string, workspaceConfig?: LocalWorkspaceConfig): Promise<ScheduleData> {
    const config = workspaceConfig ?? (await this.loadWorkspaceConfig());
    const peopleRes = await this.request('api/micmen');
    const peopleRows = Array.isArray(peopleRes.mic_men) ? peopleRes.mic_men : [];
    const people: Person[] = peopleRows.map((p: Record<string, unknown>) => {
      let custom: string[] = [];
      try {
        const parsed = JSON.parse(String(p.custom_department_ids_json ?? '[]'));
        if (Array.isArray(parsed)) custom = parsed.map(String);
      } catch {
        custom = [];
      }
      return {
        id: String(p.id ?? ''),
        name: String(p.name ?? ''),
        group: Number(p.group_number ?? 1),
        status: String(p.status ?? 'active'),
        noThursday: Number(p.no_thursday ?? 0) !== 0,
        mic: Number(p.role_mic ?? 0) !== 0,
        audio: Number(p.role_audio ?? 0) !== 0,
        video: Number(p.role_video ?? 0) !== 0,
        platform: Number(p.role_attendant ?? 0) !== 0,
        gate: Number(p.role_gate ?? 0) !== 0,
        remarks: String(p.remarks ?? ''),
        allowDuplicate: Boolean(p.allow_duplicate),
        ignoreMeetingConflict: Boolean(p.ignore_meeting_conflict),
        neverAutoAssign: Boolean(p.never_auto_assign),
        assignmentPriority: String(p.assignment_priority ?? 'normal'),
        avatarUpdatedAt: p.avatar_updated_at && p.avatar_updated_at !== 'null' ? String(p.avatar_updated_at) : null,
        customDepartmentIds: custom,
      };
    });

    const schedRes = await this.request(`api/workspace/schedule?month=${encodeURIComponent(month)}`);
    const rows = Array.isArray(schedRes.meetings) ? schedRes.meetings : [];
    const meetings: Meeting[] = rows
      .map((row: Record<string, unknown>) => {
        const slotsJson = Array.isArray(row.slots) ? row.slots : [];
        const slots: Slot[] = slotsJson.map((s: Record<string, unknown>) => ({
          key: String(s.role_id ?? ''),
          label: String(s.role_label ?? ''),
          personId: s.person_id && s.person_id !== 'null' ? String(s.person_id) : null,
          name: s.person_name && s.person_name !== 'null' ? String(s.person_name) : null,
          department: String(s.department_id ?? ''),
          backup: Boolean(s.backup),
          locked: Boolean(s.locked),
        }));
        const groupJson = Array.isArray(row.eligible_groups) ? row.eligible_groups : [];
        return {
          date: String(row.meeting_date ?? ''),
          type: String(row.meeting_id ?? ''),
          time: String(row.meeting_time ?? ''),
          slots,
          eligibleGroups: groupJson.map(Number),
          displayLabel: row.meeting_label ? String(row.meeting_label) : null,
          dayOfWeek: row.day_of_week !== undefined ? Number(row.day_of_week) : null,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));

    const settingsRes = await this.request('api/settings');
    const settingsObj = (settingsRes.settings ?? {}) as Record<string, unknown>;
    const byDow = new Map(config.meetings.map((m) => [m.dayOfWeek, m.time]));
    const settings: WorkspaceSettings = {
      name: String(settingsObj.congregation_name ?? 'Congregation'),
      thursday: byDow.get(4) ?? '18:00',
      saturday: byDow.get(6) ?? '15:30',
      sunday: byDow.get(7) ?? '07:45',
    };

    return { people, meetings, settings };
  }

  async loadTaskReviews(month: string, allHistory = false): Promise<TaskReview[]> {
    const endpoint = allHistory
      ? 'api/workspace/task-reviews?all=1'
      : `api/workspace/task-reviews?month=${encodeURIComponent(month)}`;
    const res = await this.request(endpoint);
    const rows = Array.isArray(res.reviews) ? res.reviews : [];
    return rows.map((r: Record<string, unknown>) => ({
      date: String(r.meeting_date ?? ''),
      type: String(r.meeting_type ?? ''),
      department: String(r.department ?? ''),
      slotKey: String(r.slot_key ?? ''),
      personId: String(r.person_id ?? ''),
      personName: String(r.person_name ?? ''),
      status: String(r.status ?? ''),
      note: String(r.note ?? ''),
    }));
  }

  async saveTaskReview(
    meeting: Meeting,
    slot: Slot,
    status: string,
    substitute: Person | null,
    reason: string,
    originalStatus: string | null
  ) {
    const storedStatus = status === 'cancelled' ? 'excused' : status;
    await this.request('api/workspace/task-reviews', 'POST', {
      meeting_date: meeting.date,
      meeting_id: meeting.type,
      department_id: slot.department,
      role_id: slot.key,
      person_id: slot.personId ? Number(slot.personId) || null : null,
      status: storedStatus,
      note: buildTaskReviewNote(substitute, reason, originalStatus),
    });
  }

  async assign(meeting: Meeting, slot: Slot, person: Person | null) {
    await this.request('api/workspace/assignments', 'POST', {
      meeting_date: meeting.date,
      meeting_id: meeting.type,
      meeting_time: meeting.time,
      department_id: slot.department,
      role_id: slot.key,
      person_id: person ? Number(person.id) || null : null,
      locked: slot.locked,
    });
  }

  async createPerson(person: Person) {
    await this.request('api/micmen', 'POST', personPayload(person));
  }

  async updatePerson(person: Person) {
    await this.request('api/micmen', 'PUT', { ...personPayload(person), id: Number(person.id) });
  }

  async deletePerson(id: string) {
    await this.request(`api/micmen?id=${encodeURIComponent(id)}`, 'DELETE');
  }

  async loadUsers(): Promise<ManagedUser[]> {
    const res = await this.request('api/users');
    const rows = Array.isArray(res.users) ? res.users : [];
    return rows.map((row: Record<string, unknown>) => ({
      id: String(row.id ?? ''),
      username: String(row.username ?? ''),
      displayName: String(row.display_name ?? ''),
      role: String(row.role ?? 'viewer'),
      active: row.is_active === true || row.is_active === 1 || row.is_active === '1' || row.is_active === 'true',
      hasAvatar: Number(row.has_avatar ?? 0) !== 0,
      avatarUpdatedAt: String(row.avatar_updated_at ?? ''),
      permissions: String(row.permissions_json ?? '{}'),
    }));
  }

  async createUser(
    username: string,
    displayName: string,
    password: string,
    confirmPassword: string,
    role: string,
    departments: string[],
    actions: string[]
  ) {
    await this.request('api/users', 'POST', {
      username,
      display_name: displayName,
      password,
      confirm_password: confirmPassword,
      role,
      permissions: { departments, actions },
    });
  }

  async setUserActive(user: ManagedUser, active: boolean) {
    await this.request('api/users', 'PUT', { id: Number(user.id), role: user.role, is_active: active });
  }

  async setUserRole(user: ManagedUser, role: string) {
    await this.request('api/users', 'PUT', { id: Number(user.id), role, is_active: user.active });
  }

  async savePageAccess(user: ManagedUser, pages: string[]) {
    await this.request('api/users', 'PUT', { id: Number(user.id), pages });
  }

  async resetUserPassword(user: ManagedUser, password: string, confirm: string) {
    await this.request('api/users/password', 'POST', {
      id: Number(user.id),
      password,
      confirm_password: confirm,
    });
  }

  async deleteUser(user: ManagedUser) {
    await this.request(`api/users?id=${encodeURIComponent(user.id)}`, 'DELETE');
  }

  async saveWorkspace(settings: WorkspaceSettings): Promise<WorkspaceSettings> {
    const res = await this.request('api/settings', 'PUT', {
      congregation_name: settings.name,
      thursday_time: settings.thursday,
      saturday_time: settings.saturday,
      sunday_time: settings.sunday,
    });
    const u = (res.settings ?? {}) as Record<string, unknown>;
    return {
      name: String(u.congregation_name ?? settings.name),
      thursday: String(u.thursday_time ?? settings.thursday),
      saturday: String(u.saturday_time ?? settings.saturday),
      sunday: String(u.sunday_time ?? settings.sunday),
    };
  }

  async saveProfile(displayName: string): Promise<UserInfo> {
    const res = await this.request('api/account/profile', 'PUT', { display_name: displayName });
    return parseUser(res.user as Record<string, unknown>);
  }

  async downloadAvatarUrl(endpoint: string): Promise<string | null> {
    const s = readSession();
    if (!s.accessToken) return null;
    try {
      const res = await fetch(API_BASE + endpoint, {
        headers: { Authorization: `Bearer ${s.accessToken}`, Accept: 'image/webp' },
      });
      if (res.status === 404 || !res.ok) return null;
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }
}
