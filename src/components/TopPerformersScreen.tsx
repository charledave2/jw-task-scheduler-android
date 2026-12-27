import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Person, ScheduleData, TaskReview, UserInfo } from '../types';
import {
  addDays,
  deptLabel,
  formatLocalDate,
  friendlyDate,
  meetingLabel,
  performancePersonId,
  taskSlotLabel,
} from '../utils';
import { Avatar, LoadingStatePanel, StatePanel } from './Ui';

interface PerformanceRow {
  person: Person;
  completed: TaskReview[];
  missed: TaskReview[];
  percent: number;
}

export const TopPerformersScreen: React.FC<{
  user: UserInfo;
  data: ScheduleData | null;
  historyReviews: TaskReview[];
  personPhotos: Record<string, string>;
  loadAllReviews: (force?: boolean) => Promise<TaskReview[]>;
  onGoTaskReview: () => void;
}> = ({ user, data, historyReviews, personPhotos, loadAllReviews, onGoTaskReview }) => {
  const [reviews, setReviews] = useState<TaskReview[]>(historyReviews);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [expandedPeople, setExpandedPeople] = useState<Set<string>>(new Set());

  const allowedDepartments = useMemo(() => {
    if (user.role !== 'assistant') return null; // null = allow all
    try {
      const parsed = JSON.parse(user.permissions || '{}');
      if (!Array.isArray(parsed.departments)) return null;
      return new Set<string>(parsed.departments);
    } catch {
      return new Set<string>();
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadAllReviews(refresh > 0)
      .then((res) => {
        if (active) setReviews(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load performance history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAllReviews, refresh]);

  const detailsStart = useMemo(() => formatLocalDate(addDays(new Date(), -20)), []);

  const rankings = useMemo<PerformanceRow[]>(() => {
    const people = data?.people ?? [];
    const byPerson = new Map<string, TaskReview[]>();
    for (const r of reviews) {
      if (r.status === 'excused') continue;
      if (allowedDepartments && !allowedDepartments.has(r.department)) continue;
      const pid = performancePersonId(r);
      const list = byPerson.get(pid) ?? [];
      list.push(r);
      byPerson.set(pid, list);
    }
    return people
      .map((person) => {
        const rows = byPerson.get(person.id) ?? [];
        if (rows.length === 0) return null;
        const completed = rows.filter((r) => r.status === 'completed');
        const missed = rows.filter((r) => r.status === 'not_completed');
        return {
          person,
          completed,
          missed,
          percent: Math.floor((completed.length * 100) / rows.length),
        };
      })
      .filter((r): r is PerformanceRow => r !== null)
      .sort(
        (a, b) =>
          b.completed.length - a.completed.length ||
          a.person.name.toLowerCase().localeCompare(b.person.name.toLowerCase())
      );
  }, [reviews, data, allowedDepartments]);

  return (
    <div className="p-4 pb-8 flex flex-col gap-3 animate-page-enter">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-[var(--md-on-surface-variant)]">
          Ranked by completed assignments. Excused tasks are excluded.
        </p>
        {user.role === 'admin' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onGoTaskReview}
              className="px-3 py-1.5 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50"
            >
              Task Review
            </button>
          </div>
        )}
      </div>

      {loading && rankings.length === 0 ? (
        <LoadingStatePanel title="Loading performance" description="Calculating completed assignments." />
      ) : error ? (
        <StatePanel
          icon="cloud-off"
          title="Performance isn’t available"
          description={error}
          isError
          actionLabel="Try again"
          onAction={() => setRefresh((r) => r + 1)}
        />
      ) : rankings.length === 0 ? (
        <StatePanel
          icon="trophy"
          title="No reviewed tasks yet"
          description="Performance rankings will appear after tasks have been reviewed."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {rankings.map((row, idx) => {
            const rank = idx + 1;
            const rankLabel =
              rank === 1 ? '1st place' : rank === 2 ? '2nd place' : rank === 3 ? '3rd place' : `Rank ${rank}`;
            const needsSupport = rank > 3 && row.missed.length > row.completed.length;
            const expanded = expandedPeople.has(row.person.id);
            const detailRows = [...row.completed, ...row.missed]
              .filter((t) => t.date >= detailsStart)
              .sort((a, b) => b.date.localeCompare(a.date));

            return (
              <div
                key={row.person.id}
                className="rounded-[20px] border border-[var(--md-outline-variant)] overflow-hidden bg-[var(--md-surface-container-lowest)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPeople((prev) => {
                      const next = new Set(prev);
                      if (next.has(row.person.id)) next.delete(row.person.id);
                      else next.add(row.person.id);
                      return next;
                    });
                  }}
                  className={`w-full text-left flex items-center gap-3 px-4 py-3.5 transition-colors ${
                    expanded ? 'bg-[var(--md-surface-container-high)]' : 'bg-[var(--md-surface-container-low)]'
                  }`}
                >
                  <Avatar name={row.person.name} size={40} photo={personPhotos[row.person.id]} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-[var(--md-primary)]">{rankLabel}</div>
                    <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                      {row.person.name}
                    </div>
                    <div className="text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                      Group {row.person.group} · {row.completed.length} completed · {row.percent}%
                      {needsSupport ? ' · Needs support' : ''}
                    </div>
                  </div>
                  {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>

                {expanded && (
                  <div className="border-t border-[var(--md-outline-variant)] p-4 flex flex-col gap-2">
                    <div className="text-xs font-semibold text-[var(--md-on-surface)]">
                      Tasks from the last 3 weeks
                    </div>
                    {detailRows.length === 0 ? (
                      <p className="text-xs text-[var(--md-on-surface-variant)]">No tasks in the last 3 weeks.</p>
                    ) : (
                      <div className="divide-y divide-[var(--md-outline-variant)]/60">
                        {detailRows.map((t, i) => (
                          <div key={`${t.date}|${t.slotKey}|${i}`} className="py-2">
                            <div className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                              {t.status === 'completed' ? 'Completed' : 'Not completed'}
                            </div>
                            <div className="text-sm text-[var(--md-on-surface)]">{taskSlotLabel(t.slotKey)}</div>
                            <div className="text-xs text-[var(--md-on-surface-variant)]">
                              {deptLabel(t.department)} · {meetingLabel(t.type)}, {friendlyDate(t.date)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
