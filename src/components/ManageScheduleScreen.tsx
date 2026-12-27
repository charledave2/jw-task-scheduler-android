import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Lock, Search, Wand2, X } from 'lucide-react';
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
  personEligible,
  prettyTime,
  slotIsAssigned,
  startOfWeekMonday,
} from '../utils';
import {
  Avatar,
  Button,
  FilterButton,
  LoadingStatePanel,
  ModalDialog,
  PageIntro,
  PeriodHeader,
  ProgressIndicator,
  RadioRow,
  StatePanel,
} from './Ui';

export interface BatchAssignmentUpdate {
  meeting: Meeting;
  slot: Slot;
  person: Person | null;
  previousPerson: Person | null;
}

export const ManageScheduleScreen: React.FC<{
  initialMonth: string;
  initialDepartment?: string | null;
  onConsumeInitialDepartment?: () => void;
  user: UserInfo;
  workspaceConfig: LocalWorkspaceConfig | null;
  currentData: ScheduleData | null;
  currentMonth: string | null;
  loadMonthForExport: (month: string) => Promise<ScheduleData>;
  onAssign: (meeting: Meeting, slot: Slot, schedule: ScheduleData) => void;
  onBatchAssign: (updates: BatchAssignmentUpdate[], successLabel: string) => Promise<void>;
  onShowToast: (message: string) => void;
}> = ({
  initialMonth,
  initialDepartment,
  onConsumeInitialDepartment,
  user,
  workspaceConfig,
  currentData,
  currentMonth,
  loadMonthForExport,
  onAssign,
  onBatchAssign,
  onShowToast,
}) => {
  const todayWeek = useMemo(() => startOfWeekMonday(new Date()), []);
  const [weekStart, setWeekStart] = useState<Date>(() => {
    if (initialMonth === monthKeyFromDate(new Date())) return todayWeek;
    const d = parseLocalDate(`${initialMonth}-01`) ?? new Date();
    return startOfWeekMonday(d);
  });
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);

  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState<string | null>(initialDepartment ?? null);
  const [openOnly, setOpenOnly] = useState(false);
  const [expandedMeetings, setExpandedMeetings] = useState<Set<string>>(new Set());
  const [didAutoExpand, setDidAutoExpand] = useState(false);
  const [loading, setLoading] = useState(true);
  const [batchBusy, setBatchBusy] = useState<'copy' | 'autofill' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [schedules, setSchedules] = useState<Array<[string, ScheduleData]>>([]);

  useEffect(() => {
    if (initialDepartment !== undefined && initialDepartment !== null) {
      setDepartmentFilter(initialDepartment);
      onConsumeInitialDepartment?.();
    }
  }, [initialDepartment, onConsumeInitialDepartment]);

  useEffect(() => {
    setExpandedMeetings(new Set());
    setDidAutoExpand(false);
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
  const totalOpenInWeek = Math.max(0, allVisibleSlots.length - filledCount);
  const editableOpenCount = useMemo(
    () =>
      meetingsWithSlots.reduce(
        (acc, { meeting }) =>
          acc + meeting.slots.filter((s) => !slotIsAssigned(s) && !s.locked && canEditSlot(user, s.department)).length,
        0
      ),
    [meetingsWithSlots, user]
  );

  const rows = meetingsWithSlots.filter(({ meeting }) => !openOnly || meeting.slots.some((s) => !slotIsAssigned(s)));
  const isThisWeek = formatLocalDate(weekStart) === formatLocalDate(todayWeek);
  const weekRangeLabel = formatDateRangeShort(weekStart, weekEnd);

  // Auto-expand the first meeting that has open slots (or first meeting overall)
  useEffect(() => {
    if (!loading && !didAutoExpand && rows.length > 0) {
      const firstOpen = rows.find(({ meeting }) => meeting.slots.some((s) => !slotIsAssigned(s))) ?? rows[0];
      setExpandedMeetings(new Set([`${firstOpen.meeting.date}|${firstOpen.meeting.type}`]));
      setDidAutoExpand(true);
    }
  }, [loading, didAutoExpand, rows]);

  const allExpanded = rows.length > 0 && rows.every(({ meeting }) => expandedMeetings.has(`${meeting.date}|${meeting.type}`));

  const handleCopyPreviousWeek = async () => {
    if (batchBusy || editableOpenCount === 0) return;
    setBatchBusy('copy');
    try {
      const prevStart = addDays(weekStart, -7);
      const prevEnd = addDays(weekEnd, -7);
      const prevMonths = Array.from(new Set([monthKeyFromDate(prevStart), monthKeyFromDate(prevEnd)]));
      const prevScheds = await Promise.all(
        prevMonths.map(async (m) => {
          if (currentData && currentMonth === m) return [m, currentData] as [string, ScheduleData];
          return [m, await loadMonthForExport(m)] as [string, ScheduleData];
        })
      );

      const prevStartIso = formatLocalDate(prevStart);
      const prevEndIso = formatLocalDate(prevEnd);
      const prevMeetings = new Map<string, Meeting>();
      for (const [mKey, sched] of prevScheds) {
        for (const m of sched.meetings) {
          if (m.date.startsWith(mKey) && m.date >= prevStartIso && m.date <= prevEndIso) {
            prevMeetings.set(`${m.date}|${m.type}`, m);
          }
        }
      }

      const updates: BatchAssignmentUpdate[] = [];
      for (const { meeting, schedule } of meetingsWithSlots) {
        const currentDate = parseLocalDate(meeting.date);
        if (!currentDate) continue;
        const prevDateIso = formatLocalDate(addDays(currentDate, -7));
        const prevMeeting = prevMeetings.get(`${prevDateIso}|${meeting.type}`);
        if (!prevMeeting) continue;

        const occupied = new Set<string>();
        const fullMeeting = allMeetings.find(
          (x) => x.meeting.date === meeting.date && x.meeting.type === meeting.type
        )?.meeting;
        for (const s of fullMeeting?.slots ?? meeting.slots) {
          if (s.personId) occupied.add(s.personId);
        }

        const peopleById = new Map(schedule.people.map((p) => [p.id, p]));
        for (const slot of meeting.slots) {
          if (slotIsAssigned(slot) || slot.locked || !canEditSlot(user, slot.department)) continue;
          const prevSlot = prevMeeting.slots.find(
            (s) => s.department === slot.department && s.key === slot.key
          );
          if (!prevSlot?.personId) continue;
          const candidate = peopleById.get(prevSlot.personId);
          if (!candidate) continue;
          if (!personEligible(candidate, meeting, slot)) continue;
          if (occupied.has(candidate.id)) continue;

          occupied.add(candidate.id);
          updates.push({ meeting, slot, person: candidate, previousPerson: null });
        }
      }

      if (updates.length === 0) {
        onShowToast('No matching assignments from the previous week to copy.');
        return;
      }
      await onBatchAssign(
        updates,
        `Copied ${updates.length} assignment${updates.length === 1 ? '' : 's'} from last week.`
      );
      setRetryCount((c) => c + 1);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not copy previous week.');
    } finally {
      setBatchBusy(null);
    }
  };

  const handleAutoFill = async () => {
    if (batchBusy || editableOpenCount === 0) return;
    setBatchBusy('autofill');
    try {
      const weeklyCount = new Map<string, number>();
      for (const { meeting } of allMeetings) {
        for (const s of meeting.slots) {
          if (s.personId) {
            weeklyCount.set(s.personId, (weeklyCount.get(s.personId) ?? 0) + 1);
          }
        }
      }

      const updates: BatchAssignmentUpdate[] = [];
      for (const { meeting, schedule } of meetingsWithSlots) {
        const occupied = new Set<string>();
        const fullMeeting = allMeetings.find(
          (x) => x.meeting.date === meeting.date && x.meeting.type === meeting.type
        )?.meeting;
        for (const s of fullMeeting?.slots ?? meeting.slots) {
          if (s.personId) occupied.add(s.personId);
        }

        for (const slot of meeting.slots) {
          if (slotIsAssigned(slot) || slot.locked || !canEditSlot(user, slot.department)) continue;
          const eligible = schedule.people
            .filter((p) => !p.neverAutoAssign && personEligible(p, meeting, slot) && !occupied.has(p.id))
            .sort(
              (a, b) =>
                (weeklyCount.get(a.id) ?? 0) - (weeklyCount.get(b.id) ?? 0) ||
                a.name.toLowerCase().localeCompare(b.name.toLowerCase())
            );
          const pick = eligible[0];
          if (!pick) continue;

          occupied.add(pick.id);
          weeklyCount.set(pick.id, (weeklyCount.get(pick.id) ?? 0) + 1);
          updates.push({ meeting, slot, person: pick, previousPerson: null });
        }
      }

      if (updates.length === 0) {
        onShowToast('No eligible members available to fill remaining open slots.');
        return;
      }
      await onBatchAssign(
        updates,
        `Auto-filled ${updates.length} open slot${updates.length === 1 ? '' : 's'}.`
      );
      setRetryCount((c) => c + 1);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not auto-fill open slots.');
    } finally {
      setBatchBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 animate-page-enter">
      <div className="hidden lg:block">
        <PageIntro
          title="Manage Schedule"
          description="Assign eligible brothers to open meeting positions week by week."
        />
      </div>

      {/* Week toolbar */}
      <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 px-3 py-2.5 flex flex-col gap-2">
        <PeriodHeader
          title={
            <button
              type="button"
              onClick={() => setWeekPickerOpen(true)}
              className="px-3 py-1.5 rounded-lg text-sm font-semibold text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 transition-colors tabular-nums whitespace-nowrap"
            >
              {weekRangeLabel}
            </button>
          }
          prevLabel="Previous week"
          nextLabel="Next week"
          onPrev={() => setWeekStart((d) => addDays(d, -7))}
          onNext={() => setWeekStart((d) => addDays(d, 7))}
          resetAction={
            <div className="flex items-center gap-1.5">
              {rows.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden sm:inline-flex"
                  onClick={() => {
                    if (allExpanded) setExpandedMeetings(new Set());
                    else setExpandedMeetings(new Set(rows.map(({ meeting }) => `${meeting.date}|${meeting.type}`)));
                  }}
                >
                  {allExpanded ? 'Collapse all' : 'Expand all'}
                </Button>
              )}
              <Button
                variant="tonal"
                size="sm"
                disabled={isThisWeek}
                onClick={() => setWeekStart(todayWeek)}
              >
                This week
              </Button>
            </div>
          }
        />

        {/* Quick week fill actions */}
        {!loading && !error && allMeetings.length > 0 && editableOpenCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--md-outline-variant)]/40">
            <Button
              variant="outlined"
              size="sm"
              disabled={batchBusy !== null}
              onClick={handleCopyPreviousWeek}
            >
              {batchBusy === 'copy' ? <ProgressIndicator size={14} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />}
              Copy previous week
            </Button>
            <Button
              variant="tonal"
              size="sm"
              disabled={batchBusy !== null}
              onClick={handleAutoFill}
            >
              {batchBusy === 'autofill' ? <ProgressIndicator size={14} /> : <Wand2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
              Auto-fill open ({editableOpenCount})
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto lg:flex-wrap no-scrollbar pb-0.5">
        <FilterButton selected={openOnly} onClick={() => setOpenOnly((v) => !v)}>
          {openOnly && <Check className="w-3.5 h-3.5" strokeWidth={1.75} />}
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
        <StatePanel
          icon="calendar"
          title={
            allMeetings.length === 0
              ? 'No meetings this week'
              : meetingsWithSlots.length === 0
                ? 'No assignments for this department'
                : 'No open assignments'
          }
          description={
            allMeetings.length === 0
              ? 'Choose another week or configure meeting rules in Settings.'
              : 'Try adjusting your department or open-slot filters.'
          }
          actionLabel={openOnly || activeFilter ? 'Clear filters' : null}
          onAction={() => {
            setOpenOnly(false);
            setDepartmentFilter(null);
          }}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {rows.map(({ meeting, schedule }) => {
            const key = `${meeting.date}|${meeting.type}`;
            const expanded = expandedMeetings.has(key);
            const visibleSlots = openOnly ? meeting.slots.filter((s) => !slotIsAssigned(s)) : meeting.slots;
            const meetingFilled = meeting.slots.filter(slotIsAssigned).length;
            const openCount = meeting.slots.length - meetingFilled;
            const meetingPct = meeting.slots.length === 0 ? 0 : Math.round((meetingFilled / meeting.slots.length) * 100);
            const statusText =
              meeting.slots.length === 0
                ? 'No assignments'
                : openCount === 0
                  ? 'All assigned'
                  : `${openCount} open`;

            return (
              <div key={key} className="flex flex-col gap-1.5">
                {/* Compact week summary above each meeting */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                  <div className="flex items-center gap-2 text-[var(--md-on-surface-variant)] tabular-nums min-w-0">
                    <span className="font-semibold text-[var(--md-on-surface)] truncate">
                      Week of {weekRangeLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">
                      {filledCount}/{allVisibleSlots.length} filled
                    </span>
                    {totalOpenInWeek > 0 && (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline whitespace-nowrap text-[var(--md-primary)] font-medium">
                          {totalOpenInWeek} open this week
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 tabular-nums shrink-0">
                    <div className="w-16 h-1.5 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                        style={{ width: `${meetingPct}%` }}
                      />
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        openCount > 0 ? 'text-[var(--md-primary)]' : 'text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      {meetingFilled}/{meeting.slots.length}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--md-outline-variant)]/55 overflow-hidden bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)]">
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
                    className={`w-full text-left flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                      expanded
                        ? 'bg-[var(--md-secondary-container)]/75 text-[var(--md-on-secondary-container)]'
                        : 'hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)]'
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
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    )}
                  </button>

                  {expanded && (
                    <div className="divide-y divide-[var(--md-outline-variant)]/45">
                      {visibleSlots.length === 0 ? (
                        <div className="px-5 py-4 text-sm text-[var(--md-on-surface-variant)]">No assignments</div>
                      ) : (
                        visibleSlots.map((slot) => {
                          const editable = canEditSlot(user, slot.department) && !slot.locked;
                          const assigned = slotIsAssigned(slot);
                          const actionLabel = editable ? (assigned ? 'Change' : 'Assign') : null;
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
                              className={`flex items-center justify-between gap-4 px-5 py-3 ${
                                editable
                                  ? 'cursor-pointer hover:bg-[var(--md-surface-container)]/70 dark:hover:bg-[var(--md-surface-container-high)]/60 transition-colors'
                                  : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-2 sm:items-center gap-0.5 sm:gap-4">
                                <div className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                                  {slot.label}
                                </div>
                                <div
                                  className={`text-xs sm:text-sm truncate ${
                                    assigned
                                      ? 'text-[var(--md-on-surface-variant)]'
                                      : 'text-[var(--md-primary)] font-medium'
                                  }`}
                                >
                                  {slot.name || (assigned ? 'Assigned member' : 'Unassigned')}
                                </div>
                              </div>
                              {slot.locked ? (
                                <Lock
                                  className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0"
                                  strokeWidth={1.75}
                                  aria-label="Protected"
                                />
                              ) : actionLabel ? (
                                <span className="text-xs font-semibold text-[var(--md-primary)] shrink-0 whitespace-nowrap">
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
            className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
          />
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setWeekPickerOpen(false)}>
              Cancel
            </Button>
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
        <div className="px-5 pt-5 pb-3 flex flex-col gap-2.5 border-b border-[var(--md-outline-variant)]/55">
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
              className="p-1.5 rounded-lg hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]"
              strokeWidth={1.75}
            />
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
