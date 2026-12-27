import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Lock, X } from 'lucide-react';
import { Meeting, ScheduleData } from '../types';
import {
  daysInMonth,
  formatLocalDate,
  fullDateLabel,
  meetingTitle,
  monthKeyFromDate,
  monthLabel,
  parseMonthKey,
  prettyTime,
  shiftMonth,
  slotIsAssigned,
  todayIso,
} from '../utils';
import { Button, ModalDialog, PageIntro, PeriodHeader, ProgressIndicator } from './Ui';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ScheduleCalendarScreen: React.FC<{
  month: string;
  data: ScheduleData | null;
  dataMonth: string | null;
  loading: boolean;
  error: string | null;
  requestedDate: string | null;
  shouldOpenDate: boolean;
  onConsumeRequestedDate: () => void;
  onMonthSelected: (nextMonth: string) => void;
  onRetry: () => void;
}> = ({
  month,
  data,
  dataMonth,
  loading,
  error,
  requestedDate,
  shouldOpenDate,
  onConsumeRequestedDate,
  onMonthSelected,
  onRetry,
}) => {
  const today = todayIso();
  const schedule = dataMonth === month ? data : null;

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (requestedDate && requestedDate.startsWith(month)) return requestedDate;
    if (today.startsWith(month)) return today;
    return `${month}-01`;
  });
  const [openedMeeting, setOpenedMeeting] = useState<Meeting | null>(null);

  useEffect(() => {
    if (requestedDate && requestedDate.startsWith(month)) {
      setSelectedDate(requestedDate);
    } else if (!selectedDate.startsWith(month)) {
      setSelectedDate(today.startsWith(month) ? today : `${month}-01`);
    }
    setOpenedMeeting(null);
  }, [month]);

  const meetingsByDate = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of schedule?.meetings ?? []) {
      if (!m.date.startsWith(month)) continue;
      const existing = map.get(m.date) ?? [];
      existing.push(m);
      map.set(m.date, existing);
    }
    return map;
  }, [schedule, month]);

  useEffect(() => {
    if (!requestedDate || !requestedDate.startsWith(month)) return;
    setSelectedDate(requestedDate);
    if (shouldOpenDate && !schedule && !error) return;
    if (shouldOpenDate) {
      const list = meetingsByDate.get(requestedDate) ?? [];
      if (list.length === 1) setOpenedMeeting(list[0]);
    }
    onConsumeRequestedDate();
  }, [requestedDate, month, schedule, error, shouldOpenDate, meetingsByDate, onConsumeRequestedDate]);

  const cells = useMemo(() => {
    const { year, monthIndex } = parseMonthKey(month);
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const total = daysInMonth(month);
    const list: Array<string | null> = [];
    for (let i = 0; i < firstWeekday; i++) list.push(null);
    for (let d = 1; d <= total; d++) {
      list.push(formatLocalDate(new Date(year, monthIndex, d)));
    }
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [month]);

  const agenda = meetingsByDate.get(selectedDate) ?? [];

  return (
    <div className="flex flex-col gap-5 animate-page-enter">
      <div className="hidden lg:block">
        <PageIntro
          title="Schedule Calendar"
          description="Browse meetings by month and inspect assigned positions for any date."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Month Calendar Grid */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-4 sm:p-5 flex flex-col gap-4">
          <PeriodHeader
            title={<span className="text-base font-semibold text-[var(--md-on-surface)]">{monthLabel(month)}</span>}
            prevLabel="Previous month"
            nextLabel="Next month"
            onPrev={() => onMonthSelected(shiftMonth(month, -1))}
            onNext={() => onMonthSelected(shiftMonth(month, 1))}
            resetAction={
              <Button
                variant="tonal"
                size="sm"
                onClick={() => {
                  setOpenedMeeting(null);
                  const todayMonth = monthKeyFromDate(new Date());
                  if (todayMonth === month) setSelectedDate(today);
                  else onMonthSelected(todayMonth);
                }}
              >
                Today
              </Button>
            }
          />

          <div>
            <div className="grid grid-cols-7 mb-2">
              {WEEKDAYS.map((day) => (
                <div key={day} className="text-center text-xs font-medium text-[var(--md-on-surface-variant)] py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1">
              {cells.map((dateIso, idx) => {
                if (!dateIso) return <div key={`empty-${idx}`} className="h-12 lg:h-14" />;
                const isSelected = selectedDate === dateIso;
                const isToday = today === dateIso;
                const dayMeetings = meetingsByDate.get(dateIso) ?? [];
                const count = dayMeetings.length;
                const hasOpen = dayMeetings.some((m) => m.slots.some((s) => !slotIsAssigned(s)));
                const dayNum = Number(dateIso.slice(8));
                return (
                  <button
                    key={dateIso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateIso);
                      setOpenedMeeting(null);
                    }}
                    aria-label={`${isToday ? 'Today, ' : ''}${fullDateLabel(dateIso)}${
                      count > 0 ? (hasOpen ? ', has open slots' : ', fully covered') : ''
                    }`}
                    className="h-12 lg:h-14 flex flex-col items-center justify-center rounded-xl hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
                  >
                    <span
                      className={`w-9 h-9 rounded-full inline-flex items-center justify-center text-sm tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] font-semibold'
                          : isToday
                            ? 'border border-[var(--md-primary)] text-[var(--md-primary)] font-semibold'
                            : 'text-[var(--md-on-surface)]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        count > 0
                          ? hasOpen
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-[var(--md-primary)]'
                          : 'bg-transparent'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-3 pt-3 border-t border-[var(--md-outline-variant)]/40 flex items-center justify-center gap-5 text-[11px] text-[var(--md-on-surface-variant)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--md-primary)]" aria-hidden="true" />
                Fully covered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
                Open slots
              </span>
            </div>
          </div>
        </div>

        {/* Right: Selected Day Agenda Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-5 flex flex-col gap-3">
          <div>
            <div className="text-xs font-medium text-[var(--md-on-surface-variant)]">Selected date</div>
            <h2 className="text-lg font-semibold text-[var(--md-on-surface)] mt-0.5">{fullDateLabel(selectedDate)}</h2>
          </div>

          {!schedule && (loading || !error) ? (
            <div className="py-10 flex justify-center">
              <ProgressIndicator size={36} label="Loading schedule" />
            </div>
          ) : !schedule ? (
            <div className="flex items-center justify-between gap-3 py-4">
              <span className="text-sm text-[var(--md-on-surface-variant)]">Schedule unavailable</span>
              <button
                type="button"
                onClick={onRetry}
                className="text-sm font-semibold text-[var(--md-primary)] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : agenda.length === 0 ? (
            <p className="py-6 text-sm text-[var(--md-on-surface-variant)]">
              No meetings scheduled on this date.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {agenda.map((meeting) => {
                const filled = meeting.slots.filter(slotIsAssigned).length;
                return (
                  <div
                    key={`${meeting.date}|${meeting.type}`}
                    className="rounded-xl border border-[var(--md-outline-variant)]/55 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenedMeeting(meeting)}
                      className="w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 transition-all"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{meetingTitle(meeting)}</div>
                        <div className="text-xs opacity-85 mt-0.5 tabular-nums">
                          {prettyTime(meeting.time)} · {filled} of {meeting.slots.length} filled
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0 lg:hidden" strokeWidth={1.75} />
                    </button>

                    {/* Desktop inline assignment preview */}
                    <div className="hidden lg:block divide-y divide-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)]">
                      {meeting.slots.length === 0 ? (
                        <p className="px-4 py-3 text-xs text-[var(--md-on-surface-variant)]">No assignments configured.</p>
                      ) : (
                        meeting.slots.map((slot) => (
                          <div
                            key={`${slot.department}|${slot.key}`}
                            className="flex items-center justify-between gap-3 px-4 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--md-on-surface-variant)] truncate">
                                {slot.label}
                              </div>
                              <div
                                className={`text-sm truncate ${
                                  slotIsAssigned(slot)
                                    ? 'font-medium text-[var(--md-on-surface)]'
                                    : 'text-[var(--md-on-surface-variant)]/80 italic'
                                }`}
                              >
                                {slot.name || (slotIsAssigned(slot) ? 'Assigned member' : 'Unassigned')}
                              </div>
                            </div>
                            {slot.locked && <Lock className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Meeting Detail Modal (primarily for mobile tap or full focus) */}
      <ModalDialog open={Boolean(openedMeeting)} onClose={() => setOpenedMeeting(null)} maxWidth={480}>
        {openedMeeting && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-[var(--md-outline-variant)]/55">
              <div>
                <h3 className="text-xl font-semibold text-[var(--md-on-surface)]">
                  {meetingTitle(openedMeeting)}
                </h3>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 tabular-nums">
                  {fullDateLabel(openedMeeting.date)} · {prettyTime(openedMeeting.time)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenedMeeting(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[var(--md-outline-variant)]/45">
              {openedMeeting.slots.length === 0 ? (
                <p className="px-6 py-5 text-sm text-[var(--md-on-surface-variant)]">No assignments</p>
              ) : (
                openedMeeting.slots.map((slot) => (
                  <div key={`${slot.department}|${slot.key}`} className="flex items-center justify-between gap-3 px-6 py-3.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--md-on-surface)]">{slot.label}</div>
                      <div className="text-xs text-[var(--md-on-surface-variant)]">
                        {slot.name || (slotIsAssigned(slot) ? 'Assigned member' : 'Unassigned')}
                      </div>
                    </div>
                    {slot.locked && <Lock className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
