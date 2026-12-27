import {
  ACCOUNT_PAGES,
  AppPage,
  LocalWorkspaceConfig,
  Meeting,
  Person,
  Slot,
  TaskReview,
  UserInfo,
} from './types';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function parseLocalDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
  return d;
}

export function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function monthKeyFromDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function parseMonthKey(month: string): { year: number; monthIndex: number } {
  const [y, m] = month.split('-').map(Number);
  return { year: y, monthIndex: (m || 1) - 1 };
}

export function shiftMonth(month: string, delta: number): string {
  const { year, monthIndex } = parseMonthKey(month);
  const d = new Date(year, monthIndex + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function daysInMonth(month: string): number {
  const { year, monthIndex } = parseMonthKey(month);
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function monthLabel(month: string, short = false): string {
  const { year, monthIndex } = parseMonthKey(month);
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: short ? 'short' : 'long',
    year: 'numeric',
  });
}

export function monthShortName(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'short' });
}

/** ISO day of week: 1 = Monday, ..., 7 = Sunday (matches java.time.DayOfWeek) */
export function isoDayOfWeek(d: Date): number {
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

export function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function startOfWeekMonday(d: Date): Date {
  return addDays(d, -(isoDayOfWeek(d) - 1));
}

export function firstExportWeek(month: string): Date {
  const { year, monthIndex } = parseMonthKey(month);
  return startOfWeekMonday(new Date(year, monthIndex, 1));
}

export function exportWeeks(month: string): Array<[Date, Date]> {
  const { year, monthIndex } = parseMonthKey(month);
  const endOfMonth = new Date(year, monthIndex + 1, 0);
  let monday = firstExportWeek(month);
  const weeks: Array<[Date, Date]> = [];
  while (monday <= endOfMonth) {
    weeks.push([monday, addDays(monday, 6)]);
    monday = addDays(monday, 7);
  }
  return weeks;
}

export function formatDateRangeShort(start: Date, end: Date, includeEndYear = true): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const s = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  const e = end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeEndYear ? { year: 'numeric' } : {}),
  });
  return `${s} – ${e}`;
}

export function friendlyDate(dateIso: string): string {
  const d = parseLocalDate(dateIso);
  if (!d) return dateIso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fullDateLabel(dateIso: string): string {
  const d = parseLocalDate(dateIso);
  if (!d) return dateIso;
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export function fullDateWithYear(dateIso: string): string {
  const d = parseLocalDate(dateIso);
  if (!d) return dateIso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function prettyTime(time: string): string {
  try {
    const [hStr, mStr = '00'] = time.split(':');
    const h = Number(hStr);
    if (Number.isNaN(h)) return time;
    return `${h % 12 === 0 ? 12 : h % 12}:${mStr.padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  } catch {
    return time;
  }
}

export function dayName(day: number): string {
  switch (day) {
    case 1: return 'Monday';
    case 2: return 'Tuesday';
    case 3: return 'Wednesday';
    case 4: return 'Thursday';
    case 5: return 'Friday';
    case 6: return 'Saturday';
    case 7: return 'Sunday';
    default: return 'Day';
  }
}

export function timeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour <= 11) return 'Good morning';
  if (hour >= 12 && hour <= 17) return 'Good afternoon';
  return 'Good evening';
}

export function workspaceGroupSummary(count: number | null | undefined): string {
  const total = Math.max(0, count ?? 0);
  if (total === 0) return 'Groups not configured';
  if (total === 1) return 'Group 1';
  return `Groups 1–${total}`;
}

export function roleLabel(role: string): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'assistant') return 'Department Editor';
  return 'Viewer';
}

export function deptLabel(dept: string): string {
  if (dept === 'mic') return 'Mic Men';
  if (dept === 'av') return 'Audio / Video';
  if (dept === 'attendant') return 'Platform';
  return dept.replace(/^dept:/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function meetingLabel(type: string): string {
  if (type === 'thursday') return 'Thursday';
  if (type === 'saturday') return 'Saturday';
  if (type === 'sunday') return 'Sunday';
  return type
    .replace(/_/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function meetingTitle(meeting: Meeting): string {
  return meeting.displayLabel?.trim() || meetingLabel(meeting.type);
}

export function taskSlotLabel(key: string): string {
  const clean = key.replace(/^dept:/, '');
  switch (clean) {
    case 'main_mic_1': return 'Main Mic 1';
    case 'main_mic_2': return 'Main Mic 2';
    case 'backup_mic_1': return 'Backup Mic 1';
    case 'backup_mic_2': return 'Backup Mic 2';
    case 'audio_operator': return 'Audio Operator';
    case 'video_operator': return 'Video Operator';
    case 'backup_av_operator': return 'Backup A/V Operator';
    case 'attendant_1': return 'Platform';
    case 'backup_attendant': return 'Platform Backup';
    default: return clean.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function slotIsAssigned(slot: Slot): boolean {
  return Boolean(slot.personId && slot.personId.trim().length > 0);
}

export function eligibleSummary(person: Person, config: LocalWorkspaceConfig | null): string {
  const labels: string[] = [];
  if (config) {
    for (const dept of config.departments) {
      if (!dept.active) continue;
      const normalized = dept.label
        .trim()
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      let standardEligible = false;
      if (dept.id === 'mic' || ['mic', 'mic men', 'microphone', 'microphones'].includes(normalized)) {
        standardEligible = person.mic;
      } else if (
        dept.id === 'av' ||
        ['audio video', 'audio and video', 'audio', 'video', 'audio operator', 'video operator'].includes(normalized)
      ) {
        standardEligible = person.audio || person.video;
      } else if (dept.id === 'attendant' || ['platform', 'platform operator'].includes(normalized)) {
        standardEligible = person.platform;
      }
      if (standardEligible || person.customDepartmentIds.includes(dept.id)) {
        if (!labels.includes(dept.label)) labels.push(dept.label);
      }
    }
  } else {
    if (person.mic) labels.push('Mic Men');
    if (person.audio || person.video) labels.push('Audio / Video');
    if (person.platform) labels.push('Platform');
  }
  return labels.length > 0 ? labels.join(' · ') : 'No eligible assignments';
}

export function groupAvailability(group: number, noThursday: boolean, config: LocalWorkspaceConfig | null): string {
  if (!config) return 'No eligible meeting days';
  const labels: string[] = [];
  for (const m of config.meetings) {
    if (m.active && m.eligibleGroups.includes(group) && !(noThursday && m.dayOfWeek === 4)) {
      if (!labels.includes(m.label)) labels.push(m.label);
    }
  }
  return labels.length === 0 ? 'No eligible meeting days' : labels.join(' · ');
}

export function personEligible(person: Person, meeting: Meeting, slot: Slot): boolean {
  if (person.status !== 'active') return false;
  if ((meeting.dayOfWeek === 4 || meeting.type === 'thursday') && person.noThursday) return false;
  const groupEligible = meeting.eligibleGroups
    ? meeting.eligibleGroups.includes(person.group)
    : meeting.type === 'thursday'
      ? true
      : meeting.type === 'saturday'
        ? person.group >= 5 && person.group <= 9
        : meeting.type === 'sunday'
          ? person.group >= 1 && person.group <= 4
          : true;
  if (!groupEligible) return false;
  switch (slot.department) {
    case 'mic': return person.mic;
    case 'av': return slot.key.includes('video') ? person.video : person.audio;
    case 'attendant': return person.platform;
    default: return person.customDepartmentIds.includes(slot.department);
  }
}

export function canEditSlot(user: UserInfo | null, department: string): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'assistant') return false;
  try {
    const parsed = JSON.parse(user.permissions || '{}');
    const departments: string[] | undefined = Array.isArray(parsed.departments) ? parsed.departments : undefined;
    const actions: string[] | undefined = Array.isArray(parsed.actions) ? parsed.actions : undefined;
    const mayApply = Boolean(actions?.some((a) => ['preview', 'apply', 'edit'].includes(a)));
    const hasDepartment = !departments || departments.includes(department);
    return mayApply && hasDepartment;
  } catch {
    return false;
  }
}

export function canonicalPage(page: string): string {
  if (page === 'Schedule') return 'Manage Schedule';
  if (page === 'Top Performers') return 'Reports';
  if (page === 'Settings & accounts') return 'Settings & Accounts';
  return page;
}

export function uiPageTitle(page: string): string {
  if (page === 'Schedule' || page === 'Manage Schedule') return 'Manage Schedule';
  if (page === 'Export Studio') return 'Export schedule';
  if (page === 'Settings & accounts' || page === 'Settings & Accounts') return 'Settings & Accounts';
  return page;
}

export function accountVisiblePages(permissions: string): Set<string> {
  try {
    const parsed = JSON.parse(permissions || '{}');
    if (!Array.isArray(parsed.pages)) return new Set(ACCOUNT_PAGES);
    const set = new Set<string>(parsed.pages.filter((p: string) => ACCOUNT_PAGES.includes(p as AppPage)));
    set.add('Home');
    return set;
  } catch {
    return new Set(ACCOUNT_PAGES);
  }
}

export function accountCanOpenPage(user: UserInfo | null, page: string): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const canonical = canonicalPage(page);
  if (canonical === 'Task Review' && user.role !== 'assistant') return false;
  return accountVisiblePages(user.permissions).has(canonical);
}

export interface NavDestination {
  page: AppPage | 'More';
  label: string;
  icon: 'home' | 'calendar' | 'manage' | 'export' | 'more';
}

export function primaryNavigationPage(canOpen: (page: string) => boolean): AppPage {
  if (canOpen('Manage Schedule')) return 'Manage Schedule';
  if (canOpen('Schedule Calendar')) return 'Schedule Calendar';
  return 'Home';
}

export function navigationDestinations(canOpen: (page: string) => boolean): NavDestination[] {
  const primary = primaryNavigationPage(canOpen);
  const regular: NavDestination[] = (
    [
      { page: 'Home' as const, label: 'Home', icon: 'home' as const },
      { page: 'Schedule Calendar' as const, label: 'Calendar', icon: 'calendar' as const },
      { page: 'Export Studio' as const, label: 'Export', icon: 'export' as const },
      { page: 'More' as const, label: 'More', icon: 'more' as const },
    ] as NavDestination[]
  ).filter((item) => item.page !== primary && (item.page === 'More' || canOpen(item.page)));

  const center: NavDestination =
    primary === 'Manage Schedule'
      ? { page: primary, label: 'Manage', icon: 'manage' }
      : primary === 'Schedule Calendar'
        ? { page: primary, label: 'Calendar', icon: 'calendar' }
        : { page: 'Home', label: 'Home', icon: 'home' };

  const mid = Math.floor(regular.length / 2);
  const result = [...regular];
  result.splice(mid, 0, center);
  return result;
}

export function navigationSelected(destination: string, page: string, moreOpen: boolean): boolean {
  if (destination === 'More') {
    return (
      moreOpen ||
      ['People Directory', 'Reports', 'Task Review', 'Top Performers', 'Settings & Accounts'].includes(
        uiPageTitle(page)
      )
    );
  }
  return !moreOpen && uiPageTitle(destination) === uiPageTitle(page);
}

// --- Task review note helpers ---
function parseNote(note: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(note || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function substitutePersonId(review: TaskReview): string | null {
  const val = parseNote(review.note).substitute_person_id;
  if (typeof val === 'string' && val.trim() && val !== 'null') return val;
  if (typeof val === 'number') return String(val);
  return null;
}

export function substitutePersonName(review: TaskReview): string | null {
  const val = parseNote(review.note).substitute_person_name;
  return typeof val === 'string' && val.trim() ? val : null;
}

export function reviewDisplayStatus(review: TaskReview): string {
  const reason = parseNote(review.note).reason;
  if (review.status === 'excused' && reason === 'cancelled') return 'Cancelled';
  if (review.status === 'completed') return 'Completed';
  if (review.status === 'not_completed') return 'Not completed';
  if (review.status === 'excused') return 'Excused';
  return review.status;
}

export function initialPersonStatus(review: TaskReview): string | null {
  const orig = parseNote(review.note).original_status;
  if (typeof orig === 'string' && ['excused', 'cancelled', 'not_completed'].includes(orig)) return orig;
  return null;
}

export function creditedPersonId(review: TaskReview): string {
  if (review.status === 'completed') return substitutePersonId(review) ?? review.personId;
  return review.personId;
}

export function performancePersonId(review: TaskReview): string {
  return review.status === 'completed' ? creditedPersonId(review) : review.personId;
}

export function belongsToPersonHistory(review: TaskReview, personId: string): boolean {
  if (review.status === 'completed' && substitutePersonId(review) !== null && review.personId === personId) {
    return initialPersonStatus(review) !== null;
  }
  if (review.status === 'completed') return creditedPersonId(review) === personId;
  return review.personId === personId;
}

export function displayStatusFor(review: TaskReview, personId: string): string {
  if (review.status === 'completed' && review.personId === personId && substitutePersonId(review) !== null) {
    const orig = initialPersonStatus(review);
    if (orig === 'cancelled') return 'Cancelled';
    if (orig === 'excused') return 'Excused';
    if (orig === 'not_completed') return 'Not completed';
    return 'Completed';
  }
  return reviewDisplayStatus(review);
}

export function buildTaskReviewNote(
  substitute: Person | null,
  reason: string,
  originalStatus: string | null
): string {
  return JSON.stringify({
    reason,
    original_status: originalStatus ?? null,
    substitute_person_id: substitute?.id ?? null,
    substitute_person_name: substitute?.name ?? '',
  });
}

export function syncTimeLabel(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface PosterSectionRow {
  departments: string[];
  height: number;
}

export function posterSectionRows(
  departments: string[],
  roleCounts: Record<string, number>
): PosterSectionRow[] {
  const rows: PosterSectionRow[] = [];
  for (let i = 0; i < departments.length; i += 3) {
    const ids = departments.slice(i, i + 3);
    const maxRoles = ids.reduce((m, id) => Math.max(m, roleCounts[id] ?? 0), 0);
    rows.push({
      departments: ids,
      height: Math.max(380, 140 + Math.max(0, maxRoles - 1) * 80),
    });
  }
  return rows;
}
