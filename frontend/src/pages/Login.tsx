import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, Loader2, Check, X } from 'lucide-react';
import { authApi } from '../services/api';
import type { User } from '../types/user';

interface LoginProps {
  onLogin: (user: User) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const rules = [
    { label: 'At least 8 characters', valid: password.length >= 8 },
    { label: 'One uppercase letter', valid: /[A-Z]/.test(password) },
    { label: 'One lowercase letter', valid: /[a-z]/.test(password) },
    { label: 'One number', valid: /\d/.test(password) },
  ];

  const passwordValid = rules.every((r) => r.valid);
  const canSubmit = emailValid && passwordValid && !isLoading;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setIsLoading(true);
    setError('');

    try {
      const res = await authApi.login(email, password);
      onLogin(res.data.user);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed. Please try again.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="liquid-bg flex min-h-screen items-center justify-center p-4">
      {/* Ambient orbs */}
      <div className="ambient-orb -left-20 -top-20 h-72 w-72 bg-blue-400/30" />
      <div className="ambient-orb bottom-10 right-10 h-96 w-96 bg-purple-400/30" />
      <div className="ambient-orb left-1/3 top-1/3 h-64 w-64 bg-cyan-400/20" />

      <div className="glass-card w-full max-w-md animate-slide-up p-8">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/80 to-indigo-600/80 shadow-lg">
            <Lock className="text-white" size={28} />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-600">Sign in to manage users</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@uteq.edu.mx"
                className={`glass-input pl-10 ${email && !emailValid ? 'glass-input-error' : ''}`}
                required
                autoFocus
              />
            </div>
            {email && !emailValid && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">Please enter a valid email.</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="glass-input pl-10 pr-12"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition-colors hover:text-slate-700 focus:outline-none"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/30 bg-white/20 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              Password requirements
            </p>
            <ul className="space-y-1.5">
              {rules.map((rule) => (
                <li
                  key={rule.label}
                  className={`flex items-center gap-2 text-xs transition-colors ${
                    rule.valid ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                      rule.valid ? 'bg-emerald-400/30 text-emerald-700' : 'bg-white/40 text-slate-500'
                    }`}
                  >
                    {rule.valid ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                  </span>
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-400/15 p-3 text-center text-sm font-medium text-rose-700 animate-fade-in">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="glass-button w-full disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="mr-2 inline-block h-4 w-4 animate-spin" />
            ) : null}
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
}
