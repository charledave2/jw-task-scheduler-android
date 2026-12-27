import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronRight, Search, Trash2, UserPlus } from 'lucide-react';
import { LocalWorkspaceConfig, Person, ScheduleData, TaskReview, UserInfo } from '../types';
import {
  belongsToPersonHistory,
  displayStatusFor,
  eligibleSummary,
  friendlyDate,
  groupAvailability,
  taskSlotLabel,
  workspaceGroupSummary,
} from '../utils';
import { encodeAvatarDataUrl } from '../posterRenderer';
import {
  AppSwitch,
  Avatar,
  Button,
  FilterButton,
  LoadingStatePanel,
  ModalDialog,
  PageIntro,
  ProgressIndicator,
  RadioRow,
  RowCard,
  StatePanel,
} from './Ui';

export const PeopleScreen: React.FC<{
  user: UserInfo;
  data: ScheduleData | null;
  dataMatchesMonth: boolean;
  workspaceConfig: LocalWorkspaceConfig | null;
  loading: boolean;
  error: string | null;
  personPhotos: Record<string, string>;
  historyReviews: TaskReview[];
  onLoadAllReviews: () => Promise<void>;
  onRetry: () => void;
  onSavePerson: (person: Person) => Promise<void>;
  onDeletePerson: (id: string) => Promise<void>;
  onSavePersonPhoto: (id: string, dataUrl: string) => Promise<void>;
  onRemovePersonPhoto: (id: string) => Promise<void>;
}> = ({
  user,
  data,
  dataMatchesMonth,
  workspaceConfig,
  loading,
  error,
  personPhotos,
  historyReviews,
  onLoadAllReviews,
  onRetry,
  onSavePerson,
  onDeletePerson,
  onSavePersonPhoto,
  onRemovePersonPhoto,
}) => {
  const admin = user.role === 'admin';
  const currentData = dataMatchesMonth ? data : null;
  const people = currentData?.people ?? [];

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All statuses' | 'Active' | 'Inactive / unavailable'>('All statuses');
  const [groupFilter, setGroupFilter] = useState<number | 'all'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);

  const availableGroups = useMemo(() => {
    const set = new Set<number>();
    const cfgCount = workspaceConfig?.groupCount ?? 0;
    for (let i = 1; i <= cfgCount; i++) set.add(i);
    for (const p of people) if (p.group >= 1) set.add(p.group);
    return Array.from(set).sort((a, b) => a - b);
  }, [workspaceConfig?.groupCount, people]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (filter === 'Active' && p.status !== 'active') return false;
      if (filter === 'Inactive / unavailable' && p.status === 'active') return false;
      if (groupFilter !== 'all' && p.group !== groupFilter) return false;
      return true;
    });
  }, [people, query, filter, groupFilter]);

  useEffect(() => {
    if (editorOpen && editingPerson) {
      onLoadAllReviews().catch(() => {});
    }
  }, [editorOpen, editingPerson, onLoadAllReviews]);

  const personHistory = useMemo(() => {
    if (!editingPerson) return [];
    return historyReviews
      .filter((r) => belongsToPersonHistory(r, editingPerson.id))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [historyReviews, editingPerson]);

  const hasFilters = Boolean(query.trim()) || filter !== 'All statuses' || groupFilter !== 'all';

  return (
    <div className="flex flex-col gap-4 animate-page-enter">
      <div className="hidden lg:block">
        <PageIntro
          title="People Directory"
          description={`${people.length} personnel · ${workspaceGroupSummary(workspaceConfig?.groupCount)}`}
          action={
            admin ? (
              <Button
                onClick={() => {
                  setEditingPerson(null);
                  setEditorOpen(true);
                }}
              >
                <UserPlus className="w-4 h-4" strokeWidth={1.75} />
                Add person
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Mobile summary & Add button */}
      <div className="flex lg:hidden flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-[var(--md-on-surface)] tabular-nums">
            {people.length} personnel
          </div>
          <div className="text-xs text-[var(--md-on-surface-variant)]">
            {workspaceGroupSummary(workspaceConfig?.groupCount)}
          </div>
        </div>
        {admin && (
          <Button
            size="sm"
            onClick={() => {
              setEditingPerson(null);
              setEditorOpen(true);
            }}
          >
            <UserPlus className="w-4 h-4" strokeWidth={1.75} />
            Add person
          </Button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-3.5 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people by name"
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-transparent border border-[var(--md-outline-variant)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
            />
          </div>
          {availableGroups.length > 0 && (
            <select
              value={groupFilter === 'all' ? 'all' : String(groupFilter)}
              onChange={(e) => setGroupFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              aria-label="Filter by group"
              className="px-3.5 py-2 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container-high)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] sm:w-40"
            >
              <option value="all">All groups</option>
              {availableGroups.map((g) => (
                <option key={g} value={String(g)}>
                  Group {g}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['All statuses', 'Active', 'Inactive / unavailable'] as const).map((label) => (
              <FilterButton key={label} selected={filter === label} onClick={() => setFilter(label)}>
                {label}
              </FilterButton>
            ))}
          </div>
          <span className="hidden sm:inline text-xs text-[var(--md-on-surface-variant)] tabular-nums whitespace-nowrap shrink-0">
            {shown.length} shown
          </span>
        </div>
      </div>

      {!currentData && loading ? (
        <LoadingStatePanel title="Loading directory" description="Getting personnel and group information." />
      ) : !currentData ? (
        <StatePanel
          icon="cloud-off"
          title="Directory unavailable"
          description={error || 'Check your connection and try again.'}
          isError
          actionLabel="Try again"
          onAction={onRetry}
        />
      ) : shown.length === 0 ? (
        <StatePanel
          icon={people.length === 0 ? 'groups' : 'search'}
          title={people.length === 0 ? 'No personnel yet' : 'No matching people'}
          description={
            people.length === 0
              ? 'Add congregation members to make them available for scheduling.'
              : 'Try another name, group, or status filter.'
          }
          actionLabel={hasFilters ? 'Clear filters' : admin && people.length === 0 ? 'Add person' : null}
          onAction={() => {
            if (hasFilters) {
              setQuery('');
              setFilter('All statuses');
              setGroupFilter('all');
            } else {
              setEditingPerson(null);
              setEditorOpen(true);
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {shown.map((person) => {
            const status = person.status.charAt(0).toUpperCase() + person.status.slice(1);
            const parts = [
              `Group ${person.group}`,
              status,
              person.noThursday ? 'Thursday exempt' : null,
              eligibleSummary(person, workspaceConfig),
            ].filter(Boolean);
            return (
              <RowCard
                key={person.id}
                title={person.name}
                subtitle={parts.join(' · ')}
                photoName={person.name}
                photo={personPhotos[person.id]}
                onClick={
                  admin
                    ? () => {
                        setEditingPerson(person);
                        setEditorOpen(true);
                      }
                    : undefined
                }
              />
            );
          })}
        </div>
      )}

      {editorOpen && admin && (
        <PersonEditorModal
          open={editorOpen}
          localConfig={workspaceConfig}
          person={editingPerson}
          photo={editingPerson ? personPhotos[editingPerson.id] ?? null : null}
          completedTasks={personHistory}
          onClose={() => setEditorOpen(false)}
          onSave={onSavePerson}
          onDelete={onDeletePerson}
          onPhotoSelected={onSavePersonPhoto}
          onRemovePhoto={onRemovePersonPhoto}
        />
      )}
    </div>
  );
};

const PersonEditorModal: React.FC<{
  open: boolean;
  localConfig: LocalWorkspaceConfig | null;
  person: Person | null;
  photo: string | null;
  completedTasks: TaskReview[];
  onClose: () => void;
  onSave: (person: Person) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPhotoSelected: (id: string, dataUrl: string) => Promise<void>;
  onRemovePhoto: (id: string) => Promise<void>;
}> = ({ open, localConfig, person, photo, completedTasks, onClose, onSave, onDelete, onPhotoSelected, onRemovePhoto }) => {
  const isNew = !person;
  const groupCount = Math.max(0, localConfig?.groupCount ?? 0);

  const [name, setName] = useState(person?.name ?? '');
  const [group, setGroup] = useState(person?.group ?? 1);
  const [status, setStatus] = useState(person?.status ?? 'active');
  const [noThursday, setNoThursday] = useState(person?.noThursday ?? false);
  const [mic, setMic] = useState(person?.mic ?? false);
  const [audio, setAudio] = useState(person?.audio ?? false);
  const [video, setVideo] = useState(person?.video ?? false);
  const [platform, setPlatform] = useState(person?.platform ?? false);
  const [customDepts, setCustomDepts] = useState<string[]>(person?.customDepartmentIds ?? []);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !person) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const dataUrl = await encodeAvatarDataUrl(file);
      await onPhotoSelected(person.id, dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async () => {
    if (groupCount === 0) {
      setError('Set up at least one group in Workspace settings before adding personnel.');
      return;
    }
    if (group < 1 || group > groupCount) {
      setError('Choose a group from the current Workspace setup.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Enter a name with at least 2 characters.');
      return;
    }
    if (!mic && !audio && !video && !platform && customDepts.length === 0) {
      setError('Select at least one department role.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: person?.id ?? '',
        name: name.trim(),
        group,
        status,
        noThursday,
        mic,
        audio,
        video,
        platform,
        gate: person?.gate ?? false,
        remarks: person?.remarks ?? '',
        allowDuplicate: person?.allowDuplicate ?? false,
        ignoreMeetingConflict: person?.ignoreMeetingConflict ?? false,
        neverAutoAssign: person?.neverAutoAssign ?? false,
        assignmentPriority: person?.assignmentPriority ?? 'normal',
        avatarUpdatedAt: person?.avatarUpdatedAt ?? null,
        customDepartmentIds: customDepts,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save person.');
    } finally {
      setSaving(false);
    }
  };

  const activeDepts = localConfig?.departments.filter((d) => d.active) ?? [];

  return (
    <>
      <ModalDialog open={open} onClose={() => !saving && onClose()} maxWidth={480}>
        <div className="flex flex-col max-h-[86vh]">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/55">
            <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">
              {isNew ? 'Add person' : 'Personnel profile'}
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-5">
            {!isNew && (
              <>
                <div className="flex items-center gap-3.5">
                  <Avatar name={name || person.name} size={56} photo={photo} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[var(--md-on-surface)]">Profile photo</div>
                    <div className="flex flex-wrap items-center gap-3 mt-1">
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-primary)] hover:underline"
                      >
                        <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                        {photo ? 'Change photo' : 'Add photo'}
                      </button>
                      {photo && (
                        <button
                          type="button"
                          disabled={photoBusy}
                          onClick={async () => {
                            setPhotoBusy(true);
                            try {
                              await onRemovePhoto(person.id);
                            } finally {
                              setPhotoBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-error)] hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          Remove
                        </button>
                      )}
                      {photoBusy && <ProgressIndicator size={16} />}
                    </div>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoFile} className="hidden" />
                </div>

                <div className="pt-3 border-t border-[var(--md-outline-variant)]/50">
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <div className="text-sm font-semibold text-[var(--md-on-surface)]">Task history</div>
                      <div className="text-xs text-[var(--md-on-surface-variant)]">
                        {completedTasks.length === 0 ? 'No reviewed tasks yet' : 'Reviewed assignments'}
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-[var(--md-on-surface)] tabular-nums">
                      {completedTasks.length}
                    </span>
                  </div>
                  {completedTasks.length > 0 && (
                    <div className="divide-y divide-[var(--md-outline-variant)]/45">
                      {completedTasks.slice(0, 4).map((task, idx) => (
                        <div key={`${task.date}|${task.slotKey}|${idx}`} className="py-2">
                          <div className="text-sm text-[var(--md-on-surface)]">{taskSlotLabel(task.slotKey)}</div>
                          <div className="text-xs text-[var(--md-on-surface-variant)]">
                            {displayStatusFor(task, person.id)} · {friendlyDate(task.date)}
                          </div>
                        </div>
                      ))}
                      {completedTasks.length > 4 && (
                        <div className="pt-2 text-xs font-medium text-[var(--md-on-surface-variant)]">
                          +{completedTasks.length - 4} more history items
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            <div>
              <label htmlFor="person-name" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                Full name
              </label>
              <input
                id="person-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
              />
            </div>

            <button
              type="button"
              disabled={groupCount === 0}
              onClick={() => setGroupPickerOpen(true)}
              className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--md-surface-container)] hover:brightness-95 transition-all disabled:opacity-60"
            >
              <div>
                <div className="text-sm font-medium text-[var(--md-on-surface)]">
                  {groupCount === 0 ? 'Groups not configured' : `Group ${group}`}
                </div>
                <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  {groupCount === 0
                    ? 'Configure groups in Workspace settings first.'
                    : groupAvailability(group, noThursday, localConfig)}
                </div>
              </div>
              {groupCount > 0 && <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />}
            </button>

            <div className="flex flex-col gap-1">
              <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
                Departments & roles
              </div>
              {activeDepts.length > 0 ? (
                activeDepts.map((dept) => {
                  const checked =
                    dept.id === 'mic'
                      ? mic
                      : dept.id === 'av'
                        ? audio || video
                        : dept.id === 'attendant'
                          ? platform
                          : customDepts.includes(dept.id);
                  const toggle = (enabled: boolean) => {
                    if (dept.id === 'mic') setMic(enabled);
                    else if (dept.id === 'av') {
                      setAudio(enabled);
                      setVideo(enabled);
                    } else if (dept.id === 'attendant') setPlatform(enabled);
                    else {
                      setCustomDepts((prev) =>
                        enabled ? Array.from(new Set([...prev, dept.id])) : prev.filter((id) => id !== dept.id)
                      );
                    }
                  };
                  return (
                    <label
                      key={dept.id}
                      className="flex items-center gap-3 py-2 px-2.5 rounded-xl hover:bg-[var(--md-surface-container)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggle(e.target.checked)}
                        className="w-4 h-4 accent-[var(--md-primary)]"
                      />
                      <span className="text-sm text-[var(--md-on-surface)]">{dept.label}</span>
                    </label>
                  );
                })
              ) : (
                <>
                  {[
                    ['Mic Men', mic, setMic],
                    ['Audio Operator', audio, setAudio],
                    ['Video Operator', video, setVideo],
                    ['Platform', platform, setPlatform],
                  ].map(([label, checked, setter]) => (
                    <label
                      key={label as string}
                      className="flex items-center gap-3 py-2 px-2.5 rounded-xl hover:bg-[var(--md-surface-container)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked as boolean}
                        onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                        className="w-4 h-4 accent-[var(--md-primary)]"
                      />
                      <span className="text-sm text-[var(--md-on-surface)]">{label as string}</span>
                    </label>
                  ))}
                </>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2">Status</div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['active', 'Active'],
                    ['inactive', 'Inactive'],
                    ['unavailable', 'Unavailable'],
                  ] as const
                ).map(([key, label]) => (
                  <FilterButton key={key} selected={status === key} onClick={() => setStatus(key)}>
                    {label}
                  </FilterButton>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--md-surface-container)]">
              <div>
                <div className="text-sm font-medium text-[var(--md-on-surface)]">
                  Exempt from Thursday assignments
                </div>
                <div className="text-xs text-[var(--md-on-surface-variant)]">Applies to all departments</div>
              </div>
              <AppSwitch checked={noThursday} onChange={setNoThursday} ariaLabel="Exempt from Thursday assignments" />
            </div>

            {error && <p className="text-xs text-[var(--md-error)]">{error}</p>}

            {!isNew && (
              <>
                <hr className="border-[var(--md-outline-variant)]/55" />
                <div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className="text-sm font-semibold text-[var(--md-error)] hover:underline"
                  >
                    Delete person
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[var(--md-outline-variant)]/55 flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" disabled={saving} onClick={handleSave}>
              {saving && <ProgressIndicator size={16} />}
              {isNew ? 'Add person' : 'Save changes'}
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog open={groupPickerOpen} onClose={() => setGroupPickerOpen(false)} maxWidth={380}>
        <div className="flex flex-col max-h-[75vh]">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/55">
            <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">Choose a group</h3>
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            {Array.from({ length: groupCount }, (_, i) => i + 1).map((num) => (
              <RadioRow
                key={num}
                label={`Group ${num}`}
                selected={group === num}
                onClick={() => {
                  setGroup(num);
                  setGroupPickerOpen(false);
                }}
              />
            ))}
          </div>
          <div className="px-4 py-2 border-t border-[var(--md-outline-variant)]/55 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setGroupPickerOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog open={confirmDelete && Boolean(person)} onClose={() => setConfirmDelete(false)} maxWidth={380}>
        <div className="p-6 flex flex-col gap-3">
          <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">Delete {person?.name}?</h3>
          <p className="text-sm text-[var(--md-on-surface-variant)]">
            This removes the person from the directory. Existing assignments for this person will become unassigned.
          </p>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={saving}
              onClick={async () => {
                if (!person) return;
                setSaving(true);
                try {
                  await onDelete(person.id);
                  setConfirmDelete(false);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not delete person.');
                  setConfirmDelete(false);
                } finally {
                  setSaving(false);
                }
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
};
