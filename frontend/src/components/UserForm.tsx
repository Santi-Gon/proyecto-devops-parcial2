import { useState } from 'react';
import { Button } from './Button';
import { Input } from './Input';
import type { CreateUserInput, UpdateUserInput, User } from '../types/user';

interface UserFormProps {
  user?: User | null;
  onSubmit: (data: CreateUserInput | UpdateUserInput) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const passwordRules = [
  { label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { label: 'One uppercase letter', test: (v: string) => /[A-Z]/.test(v) },
  { label: 'One lowercase letter', test: (v: string) => /[a-z]/.test(v) },
  { label: 'One number', test: (v: string) => /\d/.test(v) },
];

export function UserForm({ user, onSubmit, onCancel, isLoading = false }: UserFormProps) {
  const isEditing = Boolean(user);
  const [password, setPassword] = useState('');

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const role = String(formData.get('role') || 'USER') as 'ADMIN' | 'USER';

    if (isEditing && user) {
      const update: UpdateUserInput = {};
      if (name !== user.name) update.name = name;
      if (email !== user.email) update.email = email;
      if (role !== user.role) update.role = role;
      onSubmit(update);
    } else {
      onSubmit({ name, email, role, password } as CreateUserInput);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Full name"
        name="name"
        defaultValue={user?.name || ''}
        required
        placeholder="Jane Doe"
      />

      <Input
        label="Email"
        name="email"
        type="email"
        defaultValue={user?.email || ''}
        required
        placeholder="jane@example.com"
      />

      <div className="w-full">
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
          Role
        </label>
        <select
          name="role"
          defaultValue={user?.role || 'USER'}
          className="glass-input"
          required
        >
          <option value="USER">User</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>

      {!isEditing && (
        <>
          <Input
            label="Password"
            name="password"
            type="password"
            required={!isEditing}
            placeholder="Create a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="rounded-xl border border-white/30 bg-white/20 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              Password requirements
            </p>
            <ul className="space-y-1.5">
              {passwordRules.map((rule) => (
                <PasswordRuleItem key={rule.label} rule={rule} value={password} />
              ))}
            </ul>
          </div>
        </>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isLoading}>
          {isEditing ? 'Save changes' : 'Create user'}
        </Button>
      </div>
    </form>
  );
}

function PasswordRuleItem({ rule, value }: { rule: { label: string; test: (v: string) => boolean }; value: string }) {
  const valid = rule.test(value);

  return (
    <li className={`flex items-center gap-2 text-xs transition-colors ${valid ? 'text-emerald-700' : 'text-slate-600'}`}>
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
          valid ? 'bg-emerald-400/30 text-emerald-700' : 'bg-white/40 text-slate-500'
        }`}
      >
        {valid ? '✓' : '•'}
      </span>
      {rule.label}
    </li>
  );
}

