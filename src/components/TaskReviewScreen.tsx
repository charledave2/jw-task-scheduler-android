import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { Meeting, Person, ScheduleData, Slot, TaskReview } from '../types';
import {
  addDays,
  formatDateRangeShort,
  formatLocalDate,
  friendlyDate,
  initialPersonStatus,
  meetingTitle,
  prettyTime,
  reviewDisplayStatus,
  startOfWeekMonday,
  substitutePersonId,
  substitutePersonName,
  todayIso,
} from '../utils';
import { Avatar, LoadingStatePanel, ModalDialog, PeriodHeader, RadioRow, StatePanel } from './Ui';

const MEETING_ORDER: Record<string, number> = { thursday: 0, saturday: 1, sunday: 2 };

export const TaskReviewScreen: React.FC<{
  data: ScheduleData | null;
  personPhotos: Record<string, string>;
  loadReviewRange: (start: Date, end: Date) => Promise<[Meeting[], TaskReview[]]>;
  onViewTopPerformers: () => void;
  onReview: (
    meeting: Meeting,
    slot: Slot,
    status: string,
    substitute: Person | null,
    originalStatus: string | null
  ) => Promise<void>;
}> = ({ data, personPhotos, loadReviewRange, onViewTopPerformers, onReview }) => {
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [reviews, setReviews] = useState<TaskReview[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<[Meeting, Slot] | null>(null);
  const [substituteChoice, setSubstituteChoice] = useState<[Meeting, Slot, string] | null>(null);
  const [selectedSubstituteId, setSelectedSubstituteId] = useState<string | null>(null);
  const [pendingOriginalStatus, setPendingOriginalStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const weekLabel = formatDateRangeShort(weekStart, weekEnd);
  const today = todayIso();

  useEffect(() => {
    setExpanded(new Set());
  }, [weekStart]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    loadReviewRange(weekStart, weekEnd)
      .then(([loadedMeetings, loadedReviews]) => {
        if (!active) return;
        const filtered = loadedMeetings
          .filter((m) => m.date <= today && m.slots.some((s) => s.personId))
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) ||
              (MEETING_ORDER[a.type] ?? 9) - (MEETING_ORDER[b.type] ?? 9)
          );
        setMeetings(filtered);
        setReviews(loadedReviews);
      })
      .catch(() => {
        if (!active) return;
        setMeetings([]);
        setReviews([]);
        setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [weekStart, weekEnd, loadReviewRange, today, refresh]);

  const statusBySlot = useMemo(() => {
    const map = new Map<string, TaskReview>();
    for (const r of reviews) {
      map.set(`${r.date}|${r.type}|${r.department}|${r.slotKey}`, r);
    }
    return map;
  }, [reviews]);

  const nextWeekAllowed = formatLocalDate(addDays(weekStart, 7)) <= today;
  const allReviewed =
    meetings.length > 0 &&
    meetings.every((m) =>
      m.slots
        .filter((s) => s.personId)
        .every((s) => statusBySlot.has(`${m.date}|${m.type}|${s.department}|${s.key.replace(/^dept:/, '')}`))
    );

  const selectedReview = selected
    ? statusBySlot.get(
        `${selected[0].date}|${selected[0].type}|${selected[1].department}|${selected[1].key.replace(/^dept:/, '')}`
      )
    : undefined;

  const people = data?.people ?? [];

  return (
    <div className="p-4 pb-8 flex flex-col gap-3 animate-page-enter">
      <div className="rounded-[20px] bg-[var(--md-surface-container-low)] px-2 py-1.5">
        <PeriodHeader
          title={<span className="text-sm font-semibold text-[var(--md-on-surface)] tabular-nums">{weekLabel}</span>}
          prevLabel="Previous week"
          nextLabel="Next week"
          nextDisabled={!nextWeekAllowed}
          onPrev={() => setWeekStart((d) => addDays(d, -7))}
          onNext={() => setWeekStart((d) => addDays(d, 7))}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onViewTopPerformers}
          className="px-3 py-1.5 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50"
        >
          View top performers
        </button>
      </div>

      {loading ? (
        <LoadingStatePanel
          title="Loading weekly review"
          description="Checking assigned tasks and review status."
        />
      ) : loadError ? (
        <StatePanel
          icon="cloud-off"
          title="Couldn’t load this week"
          description="Check your connection, then retry the weekly review."
          isError
          actionLabel="Try again"
          onAction={() => setRefresh((r) => r + 1)}
        />
      ) : meetings.length === 0 ? (
        <StatePanel
          icon="calendar"
          title="No meetings to review yet"
          description="Assigned tasks appear here on or after the meeting day."
        />
      ) : allReviewed ? (
        <StatePanel
          icon="task-alt"
          title="No weekly tasks to review"
          description="All assigned tasks for this week have been reviewed."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {meetings.map((meeting) => {
            const assigned = meeting.slots.filter((s) => s.personId);
            const reviewedCount = assigned.filter((s) =>
              statusBySlot.has(`${meeting.date}|${meeting.type}|${s.department}|${s.key.replace(/^dept:/, '')}`)
            ).length;
            const key = `${meeting.date}|${meeting.type}`;
            const isExpanded = expanded.has(key);

            return (
              <div
                key={key}
                className="rounded-[20px] border border-[var(--md-outline-variant)] overflow-hidden bg-[var(--md-surface-container-lowest)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    });
                  }}
                  className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                    isExpanded
                      ? 'bg-[var(--md-surface-container-high)]'
                      : 'bg-[var(--md-surface-container-low)]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                      {meetingTitle(meeting)}, {friendlyDate(meeting.date)}
                    </div>
                    <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 tabular-nums">
                      {prettyTime(meeting.time)} · {reviewedCount} of {assigned.length} reviewed
                    </div>
                  </div>
                  {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>

                {isExpanded && (
                  <div className="divide-y divide-[var(--md-outline-variant)]/70">
                    {assigned.map((slot) => {
                      const rev = statusBySlot.get(
                        `${meeting.date}|${meeting.type}|${slot.department}|${slot.key.replace(/^dept:/, '')}`
                      );
                      const subName = rev ? substitutePersonName(rev) : null;
                      return (
                        <button
                          key={`${slot.department}|${slot.key}`}
                          type="button"
                          onClick={() => setSelected([meeting, slot])}
                          className="w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--md-surface-container)]/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-medium ${
                                rev ? 'text-[var(--md-on-surface-variant)]' : 'text-[var(--md-primary)]'
                              }`}
                            >
                              {rev ? reviewDisplayStatus(rev) : 'Needs review'}
                            </div>
                            <div className="text-sm font-medium text-[var(--md-on-surface)]">{slot.label}</div>
                            <div className="text-xs text-[var(--md-on-surface-variant)]">
                              {slot.name || 'Assigned personnel'}
                              {subName ? ` · Substitute: ${subName}` : ''}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog open={Boolean(selected)} onClose={() => setSelected(null)} maxWidth={440}>
        {selected && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="px-6 py-4">
              <h3 className="text-xl font-semibold text-[var(--md-on-surface)]">Review task</h3>
            </div>
            <div className="flex items-center gap-3 px-6 py-3 bg-[var(--md-surface-container)]">
              <Avatar
                name={selected[1].name || '?'}
                size={40}
                photo={selected[1].personId ? personPhotos[selected[1].personId] : null}
              />
              <div className="min-w-0">
                <div className="text-xs text-[var(--md-on-surface-variant)]">{selected[1].label}</div>
                <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                  {selected[1].name || 'Personnel'}
                </div>
                <div className="text-xs text-[var(--md-on-surface-variant)]">
                  {meetingTitle(selected[0])} · {friendlyDate(selected[0].date)} · {prettyTime(selected[0].time)}
                </div>
              </div>
            </div>
            <div className="px-6 pt-4 pb-2 text-xs font-semibold text-[var(--md-on-surface-variant)]">
              Task status
            </div>
            <div className="flex flex-col">
              {(
                [
                  ['completed', 'Completed'],
                  ['not_completed', 'Not completed'],
                  ['excused', 'Excused'],
                  ['cancelled', 'Cancelled'],
                ] as const
              ).map(([status, title]) => (
                <RadioRow
                  key={status}
                  label={title}
                  selected={selectedReview ? reviewDisplayStatus(selectedReview) === title : false}
                  onClick={async () => {
                    const [meeting, slot] = selected;
                    if (status === 'excused' || status === 'cancelled') {
                      setSelectedSubstituteId(selectedReview ? substitutePersonId(selectedReview) : null);
                      setPendingOriginalStatus(selectedReview ? initialPersonStatus(selectedReview) : null);
                      setSubstituteChoice([meeting, slot, status]);
                      setSelected(null);
                    } else {
                      const subId = selectedReview ? substitutePersonId(selectedReview) : null;
                      const substitute = subId ? people.find((p) => p.id === subId) ?? null : null;
                      setSelected(null);
                      await onReview(
                        meeting,
                        slot,
                        status,
                        substitute,
                        selectedReview ? initialPersonStatus(selectedReview) : null
                      );
                      setRefresh((r) => r + 1);
                    }
                  }}
                />
              ))}
            </div>
            <div className="px-4 py-3 flex justify-end">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(substituteChoice)} onClose={() => setSubstituteChoice(null)} maxWidth={440}>
        {substituteChoice && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]">
              <h3 className="text-xl font-semibold text-[var(--md-on-surface)]">
                {substituteChoice[2] === 'cancelled' ? 'Who substituted?' : 'Who covered this task?'}
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-1">
                {substituteChoice[1].name || 'Assigned person'} · {substituteChoice[1].label} ·{' '}
                {friendlyDate(substituteChoice[0].date)}
              </p>
            </div>
            <div className="flex-1 overflow-y-auto py-1">
              <RadioRow
                label="No substitute"
                selected={selectedSubstituteId === null}
                onClick={() => setSelectedSubstituteId(null)}
              />
              {people
                .filter((p) => p.id !== substituteChoice[1].personId)
                .map((candidate) => (
                  <RadioRow
                    key={candidate.id}
                    label={candidate.name}
                    subtitle={`Group ${candidate.group}`}
                    leading={<Avatar name={candidate.name} size={36} photo={personPhotos[candidate.id]} />}
                    selected={selectedSubstituteId === candidate.id}
                    onClick={() => setSelectedSubstituteId(candidate.id)}
                  />
                ))}
            </div>
            <div className="px-4 py-3 border-t border-[var(--md-outline-variant)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubstituteChoice(null)}
                className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const [meeting, slot, status] = substituteChoice;
                  const substitute = selectedSubstituteId
                    ? people.find((p) => p.id === selectedSubstituteId) ?? null
                    : null;
                  setSubstituteChoice(null);
                  await onReview(meeting, slot, status, substitute, pendingOriginalStatus);
                  setRefresh((r) => r + 1);
                }}
                className="px-5 py-2 rounded-full text-sm font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)]"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
