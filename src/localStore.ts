import {
  LocalWorkspaceConfig,
  Meeting,
  Person,
  ScheduleData,
  Slot,
  TaskReview,
  WorkspaceSettings,
} from './types';
import {
  daysInMonth,
  formatLocalDate,
  isoDayOfWeek,
  newUuid,
  parseMonthKey,
  todayIso,
} from './utils';

const STORAGE_KEY = 'jw-task-scheduler.local-workspace.v1';

interface StoredSlot {
  key: string;
  personId: string | null;
  name: string | null;
  locked: boolean;
}

interface StoredMeetingRow {
  date: string;
  type: string;
  time: string;
  slots: StoredSlot[];
}

interface LocalRoot {
  people: Person[];
  settings: WorkspaceSettings;
  months: Record<string, StoredMeetingRow[]>;
  reviews: TaskReview[];
  localConfig: LocalWorkspaceConfig;
  photos: Record<string, string>; // data URLs
}

function defaultConfig(): LocalWorkspaceConfig {
  return { groupCount: 0, departments: [], meetings: [] };
}

function legacyDefaultConfig(settings: WorkspaceSettings): LocalWorkspaceConfig {
  return {
    groupCount: 9,
    departments: [
      {
        id: 'mic',
        label: 'Mic Men',
        active: true,
        roles: [
          { id: 'main_mic_1', label: 'Main Mic 1', backup: false, active: true },
          { id: 'main_mic_2', label: 'Main Mic 2', backup: false, active: true },
          { id: 'backup_mic_1', label: 'Backup Mic 1', backup: true, active: true },
          { id: 'backup_mic_2', label: 'Backup Mic 2', backup: true, active: true },
        ],
      },
      {
        id: 'av',
        label: 'Audio / Video',
        active: true,
        roles: [
          { id: 'audio_operator', label: 'Audio Operator', backup: false, active: true },
          { id: 'video_operator', label: 'Video Operator', backup: false, active: true },
          { id: 'backup_av_operator', label: 'Backup A/V Operator', backup: true, active: true },
        ],
      },
      {
        id: 'attendant',
        label: 'Platform',
        active: true,
        roles: [
          { id: 'attendant_1', label: 'Platform', backup: false, active: true },
          { id: 'backup_attendant', label: 'Platform Backup', backup: true, active: true },
        ],
      },
    ],
    meetings: [
      { id: 'thursday', label: 'Thursday', dayOfWeek: 4, time: settings.thursday || '18:00', eligibleGroups: [1, 2, 3, 4, 5, 6, 7, 8, 9], active: true },
      { id: 'saturday', label: 'Saturday', dayOfWeek: 6, time: settings.saturday || '15:30', eligibleGroups: [5, 6, 7, 8, 9], active: true },
      { id: 'sunday', label: 'Sunday', dayOfWeek: 7, time: settings.sunday || '07:45', eligibleGroups: [1, 2, 3, 4], active: true },
    ],
  };
}

function emptyRoot(): LocalRoot {
  return {
    people: [],
    settings: {
      name: 'My Congregation',
      thursday: '18:00',
      saturday: '15:30',
      sunday: '07:45',
    },
    months: {},
    reviews: [],
    localConfig: defaultConfig(),
    photos: {},
  };
}

function normalizePerson(p: Partial<Person>): Person {
  return {
    id: p.id || newUuid(),
    name: p.name || '',
    group: typeof p.group === 'number' ? p.group : 1,
    status: p.status || 'active',
    noThursday: Boolean(p.noThursday),
    mic: Boolean(p.mic),
    audio: Boolean(p.audio),
    video: Boolean(p.video),
    platform: Boolean(p.platform),
    gate: Boolean(p.gate),
    remarks: p.remarks || '',
    allowDuplicate: Boolean(p.allowDuplicate),
    ignoreMeetingConflict: Boolean(p.ignoreMeetingConflict),
    neverAutoAssign: Boolean(p.neverAutoAssign),
    assignmentPriority: p.assignmentPriority || 'normal',
    avatarUpdatedAt: p.avatarUpdatedAt || null,
    customDepartmentIds: Array.isArray(p.customDepartmentIds) ? p.customDepartmentIds : [],
  };
}

function normalizeConfig(raw: Partial<LocalWorkspaceConfig> | undefined): LocalWorkspaceConfig {
  if (!raw || typeof raw !== 'object') return defaultConfig();
  return {
    groupCount: Math.max(0, Math.min(30, typeof raw.groupCount === 'number' ? raw.groupCount : 9)),
    departments: Array.isArray(raw.departments)
      ? raw.departments.map((d) => ({
          id: String(d.id || ''),
          label: String(d.label || ''),
          active: d.active !== false,
          roles: Array.isArray(d.roles)
            ? d.roles.map((r) => ({
                id: String(r.id || ''),
                label: String(r.label || ''),
                backup: Boolean(r.backup),
                active: r.active !== false,
              }))
            : [],
        }))
      : [],
    meetings: Array.isArray(raw.meetings)
      ? raw.meetings.map((m) => ({
          id: String(m.id || ''),
          label: String(m.label || ''),
          dayOfWeek: typeof m.dayOfWeek === 'number' ? m.dayOfWeek : 1,
          time: String(m.time || '09:00'),
          eligibleGroups: Array.isArray(m.eligibleGroups) ? m.eligibleGroups.map(Number) : [],
          active: m.active !== false,
        }))
      : [],
  };
}

export class LocalWorkspaceStore {
  private root: LocalRoot;
  private recoveryNotice: string | null = null;

  constructor() {
    this.root = this.readRoot();
  }

  private readRoot(): LocalRoot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyRoot();
      const parsed = JSON.parse(raw) as Partial<LocalRoot>;
      const settings: WorkspaceSettings = {
        name: parsed.settings?.name || 'My Congregation',
        thursday: parsed.settings?.thursday || '18:00',
        saturday: parsed.settings?.saturday || '15:30',
        sunday: parsed.settings?.sunday || '07:45',
      };
      const people = Array.isArray(parsed.people) ? parsed.people.map(normalizePerson) : [];
      const months = parsed.months && typeof parsed.months === 'object' ? parsed.months : {};
      const reviews = Array.isArray(parsed.reviews) ? parsed.reviews : [];
      const photos = parsed.photos && typeof parsed.photos === 'object' ? parsed.photos : {};
      const localConfig = normalizeConfig(parsed.localConfig);

      const hasWork = people.length > 0 || Object.keys(months).length > 0 || reviews.length > 0;
      const isLegacy =
        !hasWork && JSON.stringify(localConfig) === JSON.stringify(legacyDefaultConfig(settings));

      return {
        people,
        settings,
        months,
        reviews,
        localConfig: isLegacy ? defaultConfig() : localConfig,
        photos,
      };
    } catch {
      this.recoveryNotice = 'Local workspace data could not be read. Restore a valid .bcdv backup from Settings.';
      return emptyRoot();
    }
  }

  private save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.root));
  }

  consumeRecoveryNotice(): string | null {
    const notice = this.recoveryNotice;
    this.recoveryNotice = null;
    return notice;
  }

  getConfig(): LocalWorkspaceConfig {
    return structuredClone(this.root.localConfig);
  }

  saveConfig(value: LocalWorkspaceConfig) {
    if (value.groupCount < 0 || value.groupCount > 30) {
      throw new Error('Choose between 0 and 30 groups.');
    }
    if (this.root.people.some((p) => p.group > value.groupCount)) {
      throw new Error('Move personnel in groups above the new limit before reducing the group count.');
    }
    const deptIds = new Set(value.departments.map((d) => d.id));
    if (deptIds.size !== value.departments.length) {
      throw new Error('Department IDs must be unique.');
    }
    const meetingIds = new Set(value.meetings.map((m) => m.id));
    if (meetingIds.size !== value.meetings.length) {
      throw new Error('Meeting IDs must be unique.');
    }
    if (value.meetings.some((m) => m.dayOfWeek < 1 || m.dayOfWeek > 7)) {
      throw new Error('Meeting day is invalid.');
    }
    const settings = { ...this.root.settings };
    const thu = value.meetings.find((m) => m.active && m.dayOfWeek === 4);
    const sat = value.meetings.find((m) => m.active && m.dayOfWeek === 6);
    const sun = value.meetings.find((m) => m.active && m.dayOfWeek === 7);
    if (thu) settings.thursday = thu.time;
    if (sat) settings.saturday = sat.time;
    if (sun) settings.sunday = sun.time;

    this.root.settings = settings;
    this.root.localConfig = structuredClone(value);
    this.save();
  }

  getSchedule(month: string): ScheduleData {
    const settings = { ...this.root.settings };
    const setup = this.root.localConfig;
    const savedRows = this.root.months[month] || [];
    const savedByKey = new Map<string, StoredMeetingRow>();
    for (const row of savedRows) {
      savedByKey.set(`${row.date}|${row.type}`, row);
    }

    const { year, monthIndex } = parseMonthKey(month);
    const count = daysInMonth(month);
    const today = todayIso();
    const meetings: Meeting[] = [];

    for (let dayNum = 1; dayNum <= count; dayNum++) {
      const dateObj = new Date(year, monthIndex, dayNum);
      const dateIso = formatLocalDate(dateObj);
      const dow = isoDayOfWeek(dateObj);

      const activeRules = setup.meetings.filter((r) => r.active && r.dayOfWeek === dow);
      const archivedRules =
        dateIso < today
          ? Array.from(savedByKey.keys())
              .filter((k) => k.startsWith(`${dateIso}|`))
              .map((k) => {
                const ruleId = k.split('|')[1];
                return setup.meetings.find((r) => r.id === ruleId && !r.active);
              })
              .filter((r): r is NonNullable<typeof r> => Boolean(r))
          : [];

      const seenIds = new Set<string>();
      for (const rule of [...activeRules, ...archivedRules]) {
        if (seenIds.has(rule.id)) continue;
        seenIds.add(rule.id);

        const old = savedByKey.get(`${dateIso}|${rule.id}`);
        const time = old?.time?.trim() || rule.time;
        const storedSlots = old?.slots || [];
        const byKey = new Map<string, StoredSlot>();
        for (const s of storedSlots) byKey.set(s.key, s);

        const slots: Slot[] = [];
        for (const dept of setup.departments) {
          const isArchivedDept =
            !dept.active &&
            dateIso < today &&
            dept.roles.some((role) => {
              const savedKey = dept.id === 'mic' ? role.id : `dept:${dept.id}_${role.id}`;
              return byKey.has(savedKey);
            });
          if (!dept.active && !isArchivedDept) continue;

          for (const role of dept.roles) {
            const key = dept.id === 'mic' ? role.id : `dept:${dept.id}_${role.id}`;
            const isArchivedRole = !role.active && dateIso < today && byKey.has(key);
            if (!role.active && !isArchivedRole) continue;
            const s = byKey.get(key);
            const personId = s?.personId && s.personId !== 'null' ? s.personId : null;
            const name = s?.name && s.name !== 'null' ? s.name : null;
            slots.push({
              key,
              label: role.label,
              personId,
              name,
              department: dept.id,
              backup: role.backup,
              locked: Boolean(s?.locked),
            });
          }
        }

        meetings.push({
          date: dateIso,
          type: rule.id,
          time,
          slots,
          eligibleGroups: rule.eligibleGroups.filter((g) => g >= 1 && g <= setup.groupCount),
          displayLabel: rule.label,
          dayOfWeek: dow,
        });
      }
    }

    return {
      people: this.root.people.map((p) => ({ ...p, customDepartmentIds: [...p.customDepartmentIds] })),
      meetings,
      settings,
    };
  }

  saveAssignment(meeting: Meeting, slot: Slot, person: Person | null) {
    const month = meeting.date.slice(0, 7);
    const rows = this.root.months[month] ? [...this.root.months[month]] : [];
    const entryIdx = rows.findIndex((r) => r.date === meeting.date && r.type === meeting.type);
    let row: StoredMeetingRow;
    if (entryIdx >= 0) {
      row = { ...rows[entryIdx], slots: [...rows[entryIdx].slots] };
    } else {
      row = { date: meeting.date, type: meeting.type, time: meeting.time, slots: [] };
    }
    row.slots = row.slots.filter((s) => s.key !== slot.key);
    row.slots.push({
      key: slot.key,
      personId: person?.id ?? null,
      name: person?.name ?? null,
      locked: slot.locked,
    });
    if (entryIdx >= 0) rows[entryIdx] = row;
    else rows.push(row);
    this.root.months[month] = rows;
    this.save();
  }

  savePerson(person: Person): Person {
    const id = person.id.trim() || newUuid();
    const saved = normalizePerson({ ...person, id });
    this.root.people = [...this.root.people.filter((p) => p.id !== id), saved];
    this.save();
    return saved;
  }

  deletePerson(id: string) {
    this.root.people = this.root.people.filter((p) => p.id !== id);
    delete this.root.photos[`person:${id}`];
    this.save();
  }

  saveSettings(value: WorkspaceSettings) {
    this.root.settings = { ...value };
    const times: Record<number, string> = {
      4: value.thursday,
      6: value.saturday,
      7: value.sunday,
    };
    this.root.localConfig = {
      ...this.root.localConfig,
      meetings: this.root.localConfig.meetings.map((rule) => ({
        ...rule,
        time: times[rule.dayOfWeek] ?? rule.time,
      })),
    };
    this.save();
  }

  saveReview(review: TaskReview) {
    this.root.reviews = [
      ...this.root.reviews.filter(
        (r) => !(r.date === review.date && r.slotKey === review.slotKey && r.personId === review.personId)
      ),
      review,
    ];
    this.save();
  }

  getReviews(month: string): TaskReview[] {
    return this.root.reviews.filter((r) => r.date.startsWith(month));
  }

  getAllReviews(): TaskReview[] {
    return [...this.root.reviews];
  }

  savePhoto(id: string, dataUrl: string) {
    this.root.photos[id] = dataUrl;
    this.save();
  }

  getPhoto(id: string): string | null {
    return this.root.photos[id] || null;
  }

  removePhoto(id: string) {
    delete this.root.photos[id];
    this.save();
  }

  exportBackup(): string {
    return JSON.stringify(
      {
        ...this.root,
        backupMetadata: {
          format: 'JW Task Scheduler Device Backup',
          createdAt: new Date().toISOString(),
          fileExtension: '.bcdv',
        },
      },
      null,
      2
    );
  }

  importBackup(jsonText: string) {
    const candidate = JSON.parse(jsonText) as Record<string, unknown>;
    if (!Array.isArray(candidate.people)) {
      throw new Error('This file is not a valid JW Task Scheduler backup.');
    }
    if (!candidate.settings || typeof candidate.settings !== 'object') {
      throw new Error('The backup is missing workspace settings.');
    }
    const settings = candidate.settings as Partial<WorkspaceSettings>;
    if (!settings.name || !settings.name.trim()) {
      throw new Error('The backup does not contain a workspace name.');
    }
    if (!candidate.months || typeof candidate.months !== 'object') {
      throw new Error('The backup is missing schedule history.');
    }
    const months = candidate.months as Record<string, unknown>;
    for (const key of Object.keys(months)) {
      if (!/^\d{4}-\d{2}$/.test(key) || !Array.isArray(months[key])) {
        throw new Error('The backup contains an invalid schedule month.');
      }
    }
    for (const p of candidate.people) {
      if (!p || typeof p !== 'object') {
        throw new Error('The backup contains an invalid personnel record.');
      }
    }
    const reviews = Array.isArray(candidate.reviews) ? candidate.reviews : [];
    for (const r of reviews) {
      if (!r || typeof r !== 'object') {
        throw new Error('The backup contains an invalid task review.');
      }
    }
    const normalizedSettings: WorkspaceSettings = {
      name: settings.name.trim(),
      thursday: settings.thursday || '18:00',
      saturday: settings.saturday || '15:30',
      sunday: settings.sunday || '07:45',
    };
    const config = candidate.localConfig
      ? normalizeConfig(candidate.localConfig as Partial<LocalWorkspaceConfig>)
      : defaultConfig();

    const photos: Record<string, string> = {};
    if (candidate.photos && typeof candidate.photos === 'object') {
      for (const [k, v] of Object.entries(candidate.photos as Record<string, unknown>)) {
        if (typeof v === 'string') {
          photos[k] = v.startsWith('data:') ? v : `data:image/webp;base64,${v}`;
        }
      }
    }

    this.root = {
      people: candidate.people.map((p) => normalizePerson(p as Partial<Person>)),
      settings: normalizedSettings,
      months: months as Record<string, StoredMeetingRow[]>,
      reviews: reviews as TaskReview[],
      localConfig: config,
      photos,
    };
    this.save();
  }
}
