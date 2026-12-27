import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock, Search, X } from 'lucide-react';
import { LocalWorkspaceConfig, Meeting, Person, ScheduleData, Slot, UserInfo } from '../types';
import {
  addDays,
  canEditSlot,
  deptLabel,
  formatDateRangeShort,
  formatLocalDate,
  friendlyDate,
  meetingTitle,
  monthKeyFromDate,
  parseLocalDate,
  prettyTime,
  slotIsAssigned,
  startOfWeekMonday,
} from '../utils';
import { Avatar, FilterButton, LoadingStatePanel, ModalDialog, PeriodHeader, ProgressIndicator, RadioRow, StatePanel } from './Ui';

export const ManageScheduleScreen: React.FC<{
  initialMonth: string;
  user: UserInfo;
  workspaceConfig: LocalWorkspaceConfig | null;
  currentData: ScheduleData | null;
  currentMonth: string | null;
  loadMonthForExport: (month: string) => Promise<ScheduleData>;
  onAssign: (meeting: Meeting, slot: Slot, schedule: ScheduleData) => void;
}> = ({ initialMonth, user, workspaceConfig, currentData, currentMonth, loadMonthForExport, onAssign }) => {
  const todayWeek = useMemo(() => startOfWeekMonday(new Date()), []);
  const [weekStart, setWeekStart] = useState<Date>(() => {
    if (initialMonth === monthKeyFromDate(new Date())) return todayWeek;
    const d = parseLocalDate(`${initialMonth}-01`) ?? new Date();
    return startOfWeekMonday(d);
  });
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);

  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState<string | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [expandedMeetings, setExpandedMeetings] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [schedules, setSchedules] = useState<Array<[string, ScheduleData]>>([]);

  useEffect(() => {
    setExpandedMeetings(new Set());
  }, [weekStart]);

  useEffect(() => {
    let active = true;
    const months = Array.from(new Set([monthKeyFromDate(weekStart), monthKeyFromDate(weekEnd)]));
    setLoading(true);
    setError(null);

    Promise.all(
      months.map(async (m) => {
        if (currentData && currentMonth === m) return [m, currentData] as [string, ScheduleData];
        const loaded = await loadMonthForExport(m);
        return [m, loaded] as [string, ScheduleData];
      })
    )
      .then((res) => {
        if (!active) return;
        setSchedules(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load the week.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [weekStart, weekEnd, currentData, currentMonth, loadMonthForExport, retryCount]);

  const weekStartIso = formatLocalDate(weekStart);
  const weekEndIso = formatLocalDate(weekEnd);

  const allMeetings = useMemo(() => {
    const out: Array<{ meeting: Meeting; schedule: ScheduleData }> = [];
    for (const [mKey, sched] of schedules) {
      for (const meeting of sched.meetings) {
        if (meeting.date.startsWith(mKey) && meeting.date >= weekStartIso && meeting.date <= weekEndIso) {
          out.push({ meeting, schedule: sched });
        }
      }
    }
    return out.sort((a, b) => a.meeting.date.localeCompare(b.meeting.date) || a.meeting.time.localeCompare(b.meeting.time));
  }, [schedules, weekStartIso, weekEndIso]);

  const departmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const dept of workspaceConfig?.departments ?? []) {
      if (dept.active) map.set(dept.id, dept.label);
    }
    for (const { meeting } of allMeetings) {
      for (const s of meeting.slots) {
        if (!map.has(s.department)) map.set(s.department, deptLabel(s.department));
      }
    }
    return Array.from(map.entries());
  }, [workspaceConfig, allMeetings]);

  const activeFilter =
    departmentFilter && departmentOptions.some(([id]) => id === departmentFilter) ? departmentFilter : null;

  const meetingsWithSlots = useMemo(() => {
    const result: Array<{ meeting: Meeting; schedule: ScheduleData }> = [];
    for (const { meeting, schedule } of allMeetings) {
      const slots = activeFilter ? meeting.slots.filter((s) => s.department === activeFilter) : meeting.slots;
      if (slots.length === 0 && activeFilter) continue;
      result.push({ meeting: { ...meeting, slots }, schedule });
    }
    return result;
  }, [allMeetings, activeFilter]);

  const allVisibleSlots = meetingsWithSlots.flatMap((x) => x.meeting.slots);
  const filledCount = allVisibleSlots.filter(slotIsAssigned).length;
  const rows = meetingsWithSlots.filter(({ meeting }) => !openOnly || meeting.slots.some((s) => !slotIsAssigned(s)));
  const isThisWeek = formatLocalDate(weekStart) === formatLocalDate(todayWeek);

  return (
    <div className="p-4 pb-8 flex flex-col gap-3 animate-page-enter">
      <PeriodHeader
        title={
          <button
            type="button"
            onClick={() => setWeekPickerOpen(true)}
            className="px-3 py-1.5 rounded-full text-sm font-semibold text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 transition-colors tabular-nums"
          >
            {formatDateRangeShort(weekStart, weekEnd)}
          </button>
        }
        prevLabel="Previous week"
        nextLabel="Next week"
        onPrev={() => setWeekStart((d) => addDays(d, -7))}
        onNext={() => setWeekStart((d) => addDays(d, 7))}
        resetAction={
          <button
            type="button"
            disabled={isThisWeek}
            onClick={() => setWeekStart(todayWeek)}
            className="px-3 py-1.5 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 disabled:opacity-40 transition-colors"
          >
            This week
          </button>
        }
      />

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <FilterButton selected={openOnly} onClick={() => setOpenOnly((v) => !v)}>
          {openOnly && <Check className="w-3.5 h-3.5" />}
          Open only
        </FilterButton>
        {departmentOptions.length > 0 && (
          <>
            <FilterButton selected={activeFilter === null} onClick={() => setDepartmentFilter(null)}>
              All departments
            </FilterButton>
            {departmentOptions.map(([id, label]) => (
              <FilterButton key={id} selected={activeFilter === id} onClick={() => setDepartmentFilter(id)}>
                {label}
              </FilterButton>
            ))}
          </>
        )}
      </div>

      {allVisibleSlots.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold text-[var(--md-on-surface)] tabular-nums">
            {filledCount} of {allVisibleSlots.length} assignments filled
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
              style={{ width: `${Math.round((filledCount / allVisibleSlots.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {loading ? (
        <LoadingStatePanel title="Loading schedule" description="Getting meetings for the selected week." />
      ) : error ? (
        <StatePanel
          icon="cloud-off"
          title="Couldn’t load the schedule"
          description={error}
          isError
          actionLabel="Try again"
          onAction={() => setRetryCount((c) => c + 1)}
        />
      ) : rows.length === 0 ? (
        <p className="py-6 text-sm text-[var(--md-on-surface-variant)] text-center">
          {allMeetings.length === 0
            ? 'No meetings scheduled this week'
            : meetingsWithSlots.length === 0
              ? 'No assignments for this department'
              : 'No open assignments'}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map(({ meeting, schedule }) => {
            const key = `${meeting.date}|${meeting.type}`;
            const expanded = expandedMeetings.has(key);
            const visibleSlots = openOnly ? meeting.slots.filter((s) => !slotIsAssigned(s)) : meeting.slots;
            const openCount = meeting.slots.filter((s) => !slotIsAssigned(s)).length;
            const statusText =
              meeting.slots.length === 0
                ? 'No assignments'
                : openCount === 0
                  ? 'All assigned'
                  : `${openCount} open`;

            return (
              <div
                key={key}
                className="rounded-[20px] border border-[var(--md-outline-variant)] overflow-hidden bg-[var(--md-surface-container-lowest)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedMeetings((prev) => {
                      const next = new Set(prev);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    });
                  }}
                  className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                    expanded
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">
                      {meetingTitle(meeting)}, {friendlyDate(meeting.date)}
                    </div>
                    <div className="text-xs opacity-80 mt-0.5 tabular-nums">
                      {prettyTime(meeting.time)} · {statusText}
                    </div>
                  </div>
                  {expanded ? <ChevronUp className="w-5 h-5 shrink-0" /> : <ChevronDown className="w-5 h-5 shrink-0" />}
                </button>

                {expanded && (
                  <div className="divide-y divide-[var(--md-outline-variant)]/70">
                    {visibleSlots.length === 0 ? (
                      <div className="px-4 py-3.5 text-sm text-[var(--md-on-surface-variant)]">No assignments</div>
                    ) : (
                      visibleSlots.map((slot) => {
                        const editable = canEditSlot(user, slot.department) && !slot.locked;
                        const actionLabel = editable ? (slotIsAssigned(slot) ? 'Change' : 'Assign') : null;
                        return (
                          <div
                            key={`${slot.department}|${slot.key}`}
                            onClick={editable ? () => onAssign(meeting, slot, schedule) : undefined}
                            role={editable ? 'button' : undefined}
                            tabIndex={editable ? 0 : undefined}
                            onKeyDown={
                              editable
                                ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      onAssign(meeting, slot, schedule);
                                    }
                                  }
                                : undefined
                            }
                            className={`flex items-center justify-between gap-3 px-4 py-3.5 ${
                              editable ? 'cursor-pointer hover:bg-[var(--md-surface-container)]/60 transition-colors' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[var(--md-on-surface)]">{slot.label}</div>
                              <div className="text-xs text-[var(--md-on-surface-variant)]">
                                {slot.name || (slotIsAssigned(slot) ? 'Assigned member' : 'Unassigned')}
                              </div>
                            </div>
                            {slot.locked ? (
                              <Lock className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" aria-label="Protected" />
                            ) : actionLabel ? (
                              <span className="text-xs font-semibold text-[var(--md-primary)] shrink-0">
                                {actionLabel}
                              </span>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog open={weekPickerOpen} onClose={() => setWeekPickerOpen(false)} maxWidth={360}>
        <div className="p-5 flex flex-col gap-3">
          <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">Jump to week</h3>
          <p className="text-xs text-[var(--md-on-surface-variant)]">Choose any date in the desired week</p>
          <input
            type="date"
            defaultValue={formatLocalDate(weekStart)}
            onChange={(e) => {
              const d = parseLocalDate(e.target.value);
              if (d) {
                setWeekStart(startOfWeekMonday(d));
                setWeekPickerOpen(false);
              }
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setWeekPickerOpen(false)}
              className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50"
            >
              Cancel
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};

export const AssignmentPickerModal: React.FC<{
  open: boolean;
  meeting: Meeting;
  slot: Slot;
  candidates: Person[];
  department: string;
  personPhotos: Record<string, string>;
  onClose: () => void;
  onSelect: (person: Person | null) => Promise<void>;
}> = ({ open, meeting, slot, candidates, department, personPhotos, onClose, onSelect }) => {
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setError(null);
    }
  }, [open, meeting.date, meeting.type, slot.department, slot.key]);

  const filtered = candidates.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));

  const handleSelect = async (person: Person | null) => {
    if (saving) return;
    if ((slot.personId ?? null) === (person?.id ?? null)) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSelect(person);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save assignment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={() => !saving && onClose()} maxWidth={460}>
      <div className="flex flex-col max-h-[82vh]">
        <div className="px-5 pt-5 pb-3 flex flex-col gap-2 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xl font-semibold text-[var(--md-on-surface)]">{slot.label}</h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                {meetingTitle(meeting)} · {friendlyDate(meeting.date)} · {department}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-full hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]" />
            <input
              type="text"
              value={query}
              disabled={saving}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search eligible people"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
            />
          </div>
          {saving && (
            <div className="flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)]">
              <ProgressIndicator size={16} /> Saving…
            </div>
          )}
          {error && <p className="text-xs text-[var(--md-error)]">{error}</p>}
        </div>

        <div className="overflow-y-auto flex-1 py-1">
          <RadioRow
            label="Unassigned"
            subtitle="Leave this position empty"
            selected={!slot.personId}
            disabled={saving}
            onClick={() => handleSelect(null)}
          />
          {filtered.length === 0 ? (
            <p className="px-5 py-4 text-sm text-[var(--md-on-surface-variant)]">
              {query.trim() ? 'No people match your search' : 'No eligible people for this assignment'}
            </p>
          ) : (
            filtered.map((p) => (
              <RadioRow
                key={p.id}
                label={p.name}
                subtitle={`Group ${p.group}`}
                leading={<Avatar name={p.name} size={36} photo={personPhotos[p.id]} />}
                selected={slot.personId === p.id}
                disabled={saving}
                onClick={() => handleSelect(p)}
              />
            ))
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
