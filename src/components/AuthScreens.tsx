import React, { useState } from 'react';
import { ArrowLeft, CalendarCheck2, Cloud, Database, Eye, EyeOff, FileDown, LogIn, ShieldCheck } from 'lucide-react';
import { BrandMark, Button, ProgressIndicator } from './Ui';

const AuthShowcasePanel: React.FC = () => (
  <div className="hidden lg:flex flex-col justify-between p-12 bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border-r border-[var(--md-outline-variant)]/55">
    <div className="flex items-center gap-3">
      <BrandMark size={36} />
      <span className="text-lg font-semibold text-[var(--md-on-surface)] tracking-tight whitespace-nowrap">
        JW Task Scheduler
      </span>
    </div>

    <div className="max-w-md flex flex-col gap-6">
      <div>
        <h2 className="text-3xl font-semibold text-[var(--md-on-surface)] tracking-tight leading-tight">
          Clear, organized congregation assignments in one workspace.
        </h2>
        <p className="mt-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
          Manage meeting schedules, track department eligibility, review past assignments, and export printable weekly posters without clutter.
        </p>
      </div>

      <div className="flex flex-col gap-4 pt-4 border-t border-[var(--md-outline-variant)]/55">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--md-on-surface)]">Weekly planning & review</div>
            <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              See open slots at a glance and record completed or excused assignments.
            </div>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
            <FileDown className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--md-on-surface)]">Print-ready weekly posters</div>
            <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Preview, zoom, and export crisp PNG schedules for bulletin boards or messaging.
            </div>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--md-on-surface)]">Local or shared storage</div>
            <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Work offline with portable .bcdv backups or sync across devices in a shared workspace.
            </div>
          </div>
        </div>
      </div>
    </div>

    <div className="text-xs text-[var(--md-on-surface-variant)]">
      Designed for calm, dependable meeting coordination.
    </div>
  </div>
);

export const LoadingSplashScreen: React.FC = () => (
  <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 p-6 bg-[var(--md-background)] text-[var(--md-on-background)]">
    <BrandMark size={68} />
    <h1 className="text-2xl font-semibold text-center tracking-tight">JW Task Scheduler</h1>
    <ProgressIndicator size={40} label="Loading workspace" />
  </div>
);

export const WorkspaceModeScreen: React.FC<{
  onLocal: (name: string) => void;
  onShared: () => void;
}> = ({ onLocal, onShared }) => {
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-[var(--md-background)]">
      <AuthShowcasePanel />

      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[440px] flex flex-col">
          <div className="flex lg:hidden flex-col items-center text-center mb-6">
            <BrandMark size={60} />
            <h1 className="mt-3 text-2xl font-semibold text-[var(--md-on-surface)] tracking-tight">
              JW Task Scheduler
            </h1>
            <p className="mt-1 text-sm text-[var(--md-on-surface-variant)]">
              Choose how your congregation stores its schedule
            </p>
          </div>

          <div className="hidden lg:block mb-6">
            <h1 className="text-2xl font-semibold text-[var(--md-on-surface)] tracking-tight">
              Set up your workspace
            </h1>
            <p className="mt-1 text-sm text-[var(--md-on-surface-variant)]">
              Choose how your congregation stores its schedule.
            </p>
          </div>

          <div className="w-full rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-6 flex flex-col gap-5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">Local workspace</h2>
              <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Keep schedules, people, and reviews in this browser. Works offline with manual .bcdv backup export and restore.
              </p>

              {creating ? (
                <form
                  className="mt-4 flex flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) onLocal(name.trim());
                  }}
                >
                  <div>
                    <label htmlFor="local-name" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                      Congregation name
                    </label>
                    <input
                      id="local-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="My Congregation"
                      autoFocus
                      className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline-variant)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" onClick={() => setCreating(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={!name.trim()} className="flex-1">
                      <Database className="w-4 h-4" strokeWidth={1.75} />
                      Create workspace
                    </Button>
                  </div>
                </form>
              ) : (
                <Button variant="outlined" onClick={() => setCreating(true)} className="mt-4 w-full">
                  <Database className="w-4 h-4 text-[var(--md-primary)]" strokeWidth={1.75} />
                  Set up local workspace
                </Button>
              )}
            </div>

            <hr className="border-[var(--md-outline-variant)]/55" />

            <div>
              <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">Shared workspace</h2>
              <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Sign in to sync this congregation across devices. Your administrator provides the account credentials.
              </p>
              <Button variant="tonal" onClick={onShared} className="mt-4 w-full">
                <Cloud className="w-4 h-4 text-[var(--md-primary)]" strokeWidth={1.75} />
                Connect shared workspace
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC<{
  loading: boolean;
  error: string | null;
  onLogin: (username: string, password: string) => void;
  onBackToSetup: () => void;
}> = ({ loading, error, onLogin, onBackToSetup }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-[var(--md-background)]">
      <AuthShowcasePanel />

      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px] flex flex-col">
          <div className="flex lg:hidden flex-col items-center mb-6">
            <BrandMark size={60} />
            <h1 className="mt-3 text-xl font-semibold text-[var(--md-on-surface)] tracking-tight">
              JW Task Scheduler
            </h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (username.trim() && password) onLogin(username.trim(), password);
            }}
            className="w-full rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-6 sm:p-7"
          >
            <h2 className="text-2xl font-semibold text-[var(--md-on-surface)] tracking-tight">Welcome back</h2>
            <p className="text-sm text-[var(--md-on-surface-variant)] mt-1 mb-6">
              Sign in to your shared workspace
            </p>

            <div className="flex flex-col gap-4">
              <div>
                <label htmlFor="login-username" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline-variant)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-11 rounded-xl bg-transparent border border-[var(--md-outline-variant)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-[var(--md-error-container)] text-[var(--md-on-error-container)] text-xs font-medium">
                {error}
              </div>
            )}

            <Button type="submit" disabled={!username.trim() || !password || loading} className="mt-6 w-full">
              {loading ? (
                <ProgressIndicator size={18} label="Signing in" />
              ) : (
                <>
                  <LogIn className="w-4 h-4" strokeWidth={1.75} />
                  Sign In
                </>
              )}
            </Button>
          </form>

          <Button
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={onBackToSetup}
            className="mt-4 self-center text-[var(--md-on-surface-variant)]"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
            Back to setup
          </Button>
        </div>
      </div>
    </div>
  );
};
