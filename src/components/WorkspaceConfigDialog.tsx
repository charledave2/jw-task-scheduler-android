import React, { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { LocalDepartment, LocalMeetingRule, LocalWorkspaceConfig } from '../types';
import { dayName, newUuid } from '../utils';
import { AppSwitch, FilterButton, ModalDialog, ProgressIndicator } from './Ui';

type Tab = 'groups' | 'departments' | 'meetings';

export const WorkspaceConfigDialog: React.FC<{
  open: boolean;
  initial: LocalWorkspaceConfig;
  maxGroups: number;
  onClose: () => void;
  onSave: (config: LocalWorkspaceConfig) => Promise<void>;
}> = ({ open, initial, maxGroups, onClose, onSave }) => {
  const [groupCount, setGroupCount] = useState(initial.groupCount);
  const [departments, setDepartments] = useState<LocalDepartment[]>(() => structuredClone(initial.departments));
  const [meetings, setMeetings] = useState<LocalMeetingRule[]>(() => structuredClone(initial.meetings));
  const [tab, setTab] = useState<Tab>('groups');
  const [newDepartment, setNewDepartment] = useState('');
  const [newMeeting, setNewMeeting] = useState('');
  const [newMeetingDay, setNewMeetingDay] = useState(4);
  const [newMeetingTime, setNewMeetingTime] = useState('18:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateDept = (updated: LocalDepartment) => {
    setDepartments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };
  const updateMeeting = (updated: LocalMeetingRule) => {
    setMeetings((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  };

  const handleSave = async () => {
    const cleanDepts = departments.map((d) => ({
      ...d,
      label: d.label.trim(),
      roles: d.roles.map((r) => ({ ...r, label: r.label.trim() })),
    }));
    const cleanMeetings = meetings.map((m) => ({
      ...m,
      label: m.label.trim(),
      eligibleGroups: m.eligibleGroups.filter((g) => g >= 1 && g <= groupCount),
    }));

    if (newDepartment.trim()) {
      setTab('departments');
      setError('Add the new department or clear its name before saving.');
      return;
    }
    if (newMeeting.trim()) {
      setTab('meetings');
      setError('Add the new meeting or clear its name before saving.');
      return;
    }
    if (cleanDepts.some((d) => !d.label || d.roles.some((r) => !r.label))) {
      setTab('departments');
      setError('Enter a name for each department and role.');
      return;
    }
    if (cleanMeetings.some((m) => !m.label || (groupCount > 0 && m.eligibleGroups.length === 0))) {
      setTab('meetings');
      setError('Enter a name and select eligible groups for each meeting.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({ groupCount, departments: cleanDepts, meetings: cleanMeetings });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save workspace setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={() => !saving && onClose()} maxWidth={520}>
      <div className="flex flex-col max-h-[86vh] bg-[var(--md-surface-container-low)]">
        <div className="px-5 pt-5 pb-3">
          <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">Workspace setup</h2>
        </div>

        <div className="flex border-b border-[var(--md-outline-variant)] px-2">
          {(
            [
              ['groups', 'Groups'],
              ['departments', 'Departments'],
              ['meetings', 'Meetings'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={saving}
              onClick={() => setTab(id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === id
                  ? 'border-[var(--md-primary)] text-[var(--md-primary)]'
                  : 'border-transparent text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {tab === 'groups' && (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="text-center">
                <div className="text-base font-medium text-[var(--md-on-surface)]">Number of groups</div>
                <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  Used for personnel and meeting eligibility
                </div>
              </div>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  disabled={saving || groupCount <= 0}
                  onClick={() => setGroupCount((c) => Math.max(0, c - 1))}
                  aria-label="Remove one group"
                  className="w-11 h-11 rounded-full border border-[var(--md-outline)] inline-flex items-center justify-center disabled:opacity-35 hover:bg-[var(--md-surface-container)]"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <span className="text-3xl font-semibold tabular-nums min-w-[3ch] text-center">
                  {groupCount}
                </span>
                <button
                  type="button"
                  disabled={saving || groupCount >= maxGroups}
                  onClick={() => setGroupCount((c) => Math.min(maxGroups, c + 1))}
                  aria-label="Add one group"
                  className="w-11 h-11 rounded-full border border-[var(--md-outline)] inline-flex items-center justify-center disabled:opacity-35 hover:bg-[var(--md-surface-container)]"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              {groupCount < initial.groupCount && (
                <p className="text-xs text-[var(--md-on-surface-variant)] text-center max-w-xs">
                  Groups above {groupCount} will be removed from meeting eligibility when you save.
                </p>
              )}
            </div>
          )}

          {tab === 'departments' && (
            <>
              {departments.map((dept) => (
                <div
                  key={dept.id}
                  className="rounded-[20px] border border-[var(--md-outline-variant)] p-4 flex flex-col gap-2.5 bg-[var(--md-surface-container-lowest)]"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={dept.label}
                      disabled={saving}
                      placeholder="Department name"
                      onChange={(e) => updateDept({ ...dept, label: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-sm font-medium bg-transparent"
                    />
                    <AppSwitch
                      checked={dept.active}
                      disabled={saving}
                      ariaLabel={`${dept.label} active`}
                      onChange={(active) => updateDept({ ...dept, active })}
                    />
                    <button
                      type="button"
                      disabled={saving}
                      aria-label={`Remove ${dept.label}`}
                      onClick={() => setDepartments((prev) => prev.filter((d) => d.id !== dept.id))}
                      className="p-2 rounded-full text-[var(--md-error)] hover:bg-[var(--md-error-container)]/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="pl-2 flex flex-col gap-1.5">
                    {dept.roles.map((role) => (
                      <div key={role.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={role.label}
                          disabled={saving}
                          placeholder="Assignment role"
                          onChange={(e) =>
                            updateDept({
                              ...dept,
                              roles: dept.roles.map((r) => (r.id === role.id ? { ...r, label: e.target.value } : r)),
                            })
                          }
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[var(--md-outline-variant)] text-xs bg-transparent"
                        />
                        <AppSwitch
                          checked={role.active}
                          disabled={saving}
                          ariaLabel={`${role.label} active`}
                          onChange={(active) =>
                            updateDept({
                              ...dept,
                              roles: dept.roles.map((r) => (r.id === role.id ? { ...r, active } : r)),
                            })
                          }
                        />
                        <button
                          type="button"
                          disabled={saving}
                          aria-label={`Remove ${role.label}`}
                          onClick={() =>
                            updateDept({
                              ...dept,
                              roles: dept.roles.filter((r) => r.id !== role.id),
                            })
                          }
                          className="p-1.5 rounded-full text-[var(--md-error)] hover:bg-[var(--md-error-container)]/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        updateDept({
                          ...dept,
                          roles: [
                            ...dept.roles,
                            { id: `role_${newUuid()}`, label: '', backup: false, active: true },
                          ],
                        })
                      }
                      className="self-start px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50"
                    >
                      + Add role
                    </button>
                  </div>
                </div>
              ))}

              <div className="pt-2 flex flex-col gap-2">
                <input
                  type="text"
                  value={newDepartment}
                  disabled={saving}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  placeholder="New department name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--md-outline)] text-sm bg-transparent"
                />
                <button
                  type="button"
                  disabled={saving || !newDepartment.trim()}
                  onClick={() => {
                    setDepartments((prev) => [
                      ...prev,
                      { id: `dept_${newUuid()}`, label: newDepartment.trim(), roles: [], active: true },
                    ]);
                    setNewDepartment('');
                  }}
                  className="self-start px-4 py-2 rounded-full text-sm font-semibold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] disabled:opacity-45"
                >
                  Add department
                </button>
              </div>
            </>
          )}

          {tab === 'meetings' && (
            <>
              {meetings.map((meeting) => (
                <div
                  key={meeting.id}
                  className="rounded-[20px] border border-[var(--md-outline-variant)] p-4 flex flex-col gap-2.5 bg-[var(--md-surface-container-lowest)]"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={meeting.label}
                      disabled={saving}
                      placeholder="Meeting name"
                      onChange={(e) => updateMeeting({ ...meeting, label: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-sm font-medium bg-transparent"
                    />
                    <AppSwitch
                      checked={meeting.active}
                      disabled={saving}
                      ariaLabel={`${meeting.label} active`}
                      onChange={(active) => updateMeeting({ ...meeting, active })}
                    />
                    <button
                      type="button"
                      disabled={saving}
                      aria-label={`Remove ${meeting.label}`}
                      onClick={() => setMeetings((prev) => prev.filter((m) => m.id !== meeting.id))}
                      className="p-2 rounded-full text-[var(--md-error)] hover:bg-[var(--md-error-container)]/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <select
                      value={meeting.dayOfWeek}
                      disabled={saving}
                      onChange={(e) => updateMeeting({ ...meeting, dayOfWeek: Number(e.target.value) })}
                      className="px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-xs bg-[var(--md-surface-container)] text-[var(--md-on-surface)]"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <option key={d} value={d}>
                          {dayName(d)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={meeting.time}
                      disabled={saving}
                      onChange={(e) => updateMeeting({ ...meeting, time: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-xs bg-[var(--md-surface-container)] text-[var(--md-on-surface)]"
                    />
                  </div>

                  {groupCount > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                        Eligible groups
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from({ length: groupCount }, (_, i) => i + 1).map((g) => {
                          const selected = meeting.eligibleGroups.includes(g);
                          return (
                            <FilterButton
                              key={g}
                              selected={selected}
                              disabled={saving}
                              onClick={() => {
                                const next = selected
                                  ? meeting.eligibleGroups.filter((x) => x !== g)
                                  : [...meeting.eligibleGroups, g].sort((a, b) => a - b);
                                updateMeeting({ ...meeting, eligibleGroups: next });
                              }}
                            >
                              Group {g}
                            </FilterButton>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              <div className="pt-2 flex flex-col gap-2">
                <input
                  type="text"
                  value={newMeeting}
                  disabled={saving}
                  onChange={(e) => setNewMeeting(e.target.value)}
                  placeholder="New meeting name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--md-outline)] text-sm bg-transparent"
                />
                <div className="flex flex-wrap gap-2">
                  <select
                    value={newMeetingDay}
                    disabled={saving}
                    onChange={(e) => setNewMeetingDay(Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-xs bg-[var(--md-surface-container)] text-[var(--md-on-surface)]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <option key={d} value={d}>
                        {dayName(d)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={newMeetingTime}
                    disabled={saving}
                    onChange={(e) => setNewMeetingTime(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--md-outline-variant)] text-xs bg-[var(--md-surface-container)] text-[var(--md-on-surface)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={saving || !newMeeting.trim() || !newMeetingTime}
                  onClick={() => {
                    const allGroups = Array.from({ length: groupCount }, (_, i) => i + 1);
                    setMeetings((prev) => [
                      ...prev,
                      {
                        id: `meeting_${newUuid()}`,
                        label: newMeeting.trim(),
                        dayOfWeek: newMeetingDay,
                        time: newMeetingTime,
                        eligibleGroups: allGroups,
                        active: true,
                      },
                    ]);
                    setNewMeeting('');
                  }}
                  className="self-start px-4 py-2 rounded-full text-sm font-semibold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] disabled:opacity-45"
                >
                  Add meeting
                </button>
              </div>
            </>
          )}
        </div>

        {error && <p className="px-5 py-2 text-xs text-[var(--md-error)]">{error}</p>}

        <div className="px-4 py-3 border-t border-[var(--md-outline-variant)] flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)] inline-flex items-center gap-2 disabled:opacity-45"
          >
            {saving && <ProgressIndicator size={16} />}
            Save setup
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
