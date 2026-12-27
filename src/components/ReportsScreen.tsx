import React, { useMemo } from 'react';
import { LocalWorkspaceConfig, ScheduleData, Slot } from '../types';
import { deptLabel, slotIsAssigned } from '../utils';
import { MetricCard, RowCard } from './Ui';

export const ReportsScreen: React.FC<{
  data: ScheduleData | null;
  workspaceConfig: LocalWorkspaceConfig | null;
}> = ({ data, workspaceConfig }) => {
  const meetings = data?.meetings ?? [];
  const slots = useMemo(() => meetings.flatMap((m) => m.slots), [meetings]);
  const filled = useMemo(() => slots.filter(slotIsAssigned).length, [slots]);
  const coverage = slots.length === 0 ? 0 : Math.floor((filled * 100) / slots.length);

  const byDept = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots) {
      const list = map.get(s.department) ?? [];
      list.push(s);
      map.set(s.department, list);
    }
    return map;
  }, [slots]);

  const departmentList = useMemo(() => {
    if (workspaceConfig) {
      return workspaceConfig.departments.filter((d) => d.active).map((d) => [d.id, d.label] as [string, string]);
    }
    return Array.from(byDept.keys()).map((id) => [id, deptLabel(id)] as [string, string]);
  }, [workspaceConfig, byDept]);

  return (
    <div className="p-4 pb-8 flex flex-col gap-4 animate-page-enter">
      <div className="rounded-[20px] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] p-5 flex flex-col gap-2">
        <div className="text-xl font-semibold">Schedule coverage</div>
        <div className="text-4xl font-semibold tabular-nums">{slots.length === 0 ? '—' : `${coverage}%`}</div>
        <div className="text-sm opacity-90">Current month</div>
        <div className="mt-1 w-full h-2 rounded-full bg-[var(--md-on-primary-container)]/20 overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--md-on-primary-container)] transition-all duration-300"
            style={{ width: `${coverage}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <MetricCard value={String(meetings.length)} label="Meetings" />
        <MetricCard value={String(filled)} label="Filled" />
        <MetricCard value={String(Math.max(0, slots.length - filled))} label="Vacant" />
      </div>

      {departmentList.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-[var(--md-on-surface)] pt-2">Department Coverage</h2>
          {departmentList.map(([id, label]) => {
            const list = byDept.get(id) ?? [];
            const f = list.filter(slotIsAssigned).length;
            const v = Math.max(0, list.length - f);
            return (
              <RowCard
                key={id}
                title={label}
                subtitle={`${f} of ${list.length} positions filled`}
                trailing={`${v} vacant`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
