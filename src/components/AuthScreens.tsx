import React, { useState } from 'react';
import { ArrowLeft, Cloud, Database, Eye, EyeOff, LogIn } from 'lucide-react';
import { BrandMark, ProgressIndicator } from './Ui';

export const LoadingSplashScreen: React.FC = () => (
  <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 p-6 bg-[var(--md-background)] text-[var(--md-on-background)]">
    <BrandMark size={72} />
    <h1 className="text-2xl font-semibold text-center">JW Task Scheduler</h1>
    <ProgressIndicator size={44} label="Loading workspace" />
  </div>
);

export const WorkspaceModeScreen: React.FC<{
  onLocal: (name: string) => void;
  onShared: () => void;
}> = ({ onLocal, onShared }) => {
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-[var(--md-background)]">
      <div className="w-full max-w-md flex flex-col items-center">
        <BrandMark size={68} />
        <h1 className="mt-3.5 text-2xl font-bold text-[var(--md-on-surface)] text-center">
          JW Task Scheduler
        </h1>
        <p className="mt-1.5 mb-5 text-sm text-[var(--md-on-surface-variant)] text-center">
          Choose how your congregation stores its schedule
        </p>

        <div className="w-full rounded-[20px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)] p-5 flex flex-col gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">Local workspace</h2>
            <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
              Keep schedules, people, and reviews on this device. Works offline. You can export a backup in Settings.
            </p>
          </div>

          {creating ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) onLocal(name.trim());
              }}
            >
              <div>
                <label htmlFor="local-name" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1">
                  Congregation name
                </label>
                <input
                  id="local-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Congregation"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={!name.trim()}
                className="w-full h-12 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-45 hover:brightness-95 transition-all"
              >
                <Database className="w-4 h-4" />
                Create local workspace
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full h-12 rounded-full border border-[var(--md-outline)] text-[var(--md-on-surface)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[var(--md-surface-container)] transition-colors"
            >
              <Database className="w-4 h-4 text-[var(--md-primary)]" />
              Set up local workspace
            </button>
          )}

          <hr className="border-[var(--md-outline-variant)] my-1" />

          <div>
            <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">Shared workspace</h2>
            <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
              Sign in to a shared workspace to sync this congregation across devices. Your administrator provides the account.
            </p>
          </div>

          <button
            type="button"
            onClick={onShared}
            className="w-full h-12 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-95 transition-all"
          >
            <Cloud className="w-4 h-4 text-[var(--md-primary)]" />
            Connect shared workspace
          </button>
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
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-[var(--md-background)]">
      <div className="w-full max-w-md flex flex-col items-center">
        <BrandMark size={68} />
        <h1 className="mt-4 text-xl font-bold text-[var(--md-on-surface)]">JW Task Scheduler</h1>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (username.trim() && password) onLogin(username.trim(), password);
          }}
          className="mt-7 w-full rounded-[28px] bg-[var(--md-surface)] p-6 border border-[var(--md-outline-variant)]/50"
        >
          <h2 className="text-2xl font-bold text-[var(--md-on-surface)]">Welcome back</h2>
          <p className="text-sm text-[var(--md-on-surface-variant)] mt-1 mb-5">Sign in to your workspace</p>

          <div className="flex flex-col gap-3.5">
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-11 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)] focus:ring-1 focus:ring-[var(--md-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {error && <p className="mt-3 text-xs text-[var(--md-error)]">{error}</p>}

          <button
            type="submit"
            disabled={!username.trim() || !password || loading}
            className="mt-5 w-full h-12 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-45 hover:brightness-95 transition-all"
          >
            {loading ? (
              <ProgressIndicator size={20} label="Signing in" />
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                Sign In
              </>
            )}
          </button>
        </form>

        <button
          type="button"
          disabled={loading}
          onClick={onBackToSetup}
          className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--md-outline)] text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] transition-colors disabled:opacity-45"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to setup
        </button>
      </div>
    </div>
  );
};
