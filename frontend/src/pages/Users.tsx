import { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Plus,
  LogOut,
  Users,
  Edit2,
  Trash2,
  Power,
  PowerOff,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { authApi, usersApi } from '../services/api';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { UserForm } from '../components/UserForm';
import type { CreateUserInput, UpdateUserInput, User, UserFilters, UserStatus } from '../types/user';

interface UsersPageProps {
  currentUser: User;
  onLogout: () => void;
}

export function UsersPage({ currentUser, onLogout }: UsersPageProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [filters, setFilters] = useState<UserFilters>({ search: '', status: '', role: '', page: 1, limit: 10 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const res = await usersApi.list(filters);
      setUsers(res.data.data);
      setMeta(res.data.meta);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load users.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      // Ignore logout errors and clear local state anyway.
    }
    onLogout();
  }

  function openCreateModal() {
    setEditingUser(null);
    setIsModalOpen(true);
  }

  function openEditModal(user: User) {
    setEditingUser(user);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingUser(null);
  }

  async function handleSubmit(data: CreateUserInput | UpdateUserInput) {
    setIsSubmitting(true);
    setError('');
    try {
      if (editingUser) {
        await usersApi.update(editingUser.id, data as UpdateUserInput);
      } else {
        await usersApi.create(data as CreateUserInput);
      }
      closeModal();
      await fetchUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Operation failed.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(user: User) {
    const nextStatus: UserStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await usersApi.updateStatus(user.id, nextStatus);
      await fetchUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update status.';
      setError(message);
    }
  }

  async function handleSoftDelete(user: User) {
    if (!window.confirm(`Deactivate user "${user.name}"? This is a soft delete (status will become INACTIVE).`)) {
      return;
    }
    try {
      await usersApi.delete(user.id);
      await fetchUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to deactivate user.';
      setError(message);
    }
  }

  function updateFilter<Key extends keyof UserFilters>(key: Key, value: UserFilters[Key]) {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  }

  return (
    <div className="liquid-bg min-h-screen p-4 md:p-8">
      {/* Ambient orbs */}
      <div className="ambient-orb -right-20 -top-20 h-96 w-96 bg-indigo-400/25" />
      <div className="ambient-orb bottom-0 left-0 h-80 w-80 bg-cyan-400/25" />

      <div className="mx-auto max-w-6xl">
        <div className="glass-card mb-6 p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/80 to-indigo-600/80 shadow-lg">
                <Users className="text-white" size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-800">Users</h1>
                <p className="text-sm text-slate-600">
                  Signed in as <span className="font-medium text-slate-800">{currentUser.name}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button variant="secondary" onClick={handleLogout} className="gap-2">
                <LogOut size={16} />
                Logout
              </Button>
              <Button onClick={openCreateModal} className="gap-2">
                <Plus size={16} />
                New user
              </Button>
            </div>
          </div>
        </div>

        <div className="glass-card mb-6 p-5">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
                className="glass-input pl-10"
              />
            </div>

            <select
              value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value as UserStatus | '')}
              className="glass-input"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <select
              value={filters.role}
              onChange={(e) => updateFilter('role', e.target.value as 'ADMIN' | 'USER' | '')}
              className="glass-input"
            >
              <option value="">All roles</option>
              <option value="ADMIN">Admin</option>
              <option value="USER">User</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-400/40 bg-rose-400/15 p-4 text-center text-sm font-medium text-rose-700 animate-fade-in">
            {error}
          </div>
        )}

        <div className="glass-card overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : users.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-slate-600">No users found.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/30 bg-white/20">
                      <th className="px-5 py-3.5 font-semibold text-slate-700">Name</th>
                      <th className="px-5 py-3.5 font-semibold text-slate-700">Email</th>
                      <th className="px-5 py-3.5 font-semibold text-slate-700">Role</th>
                      <th className="px-5 py-3.5 font-semibold text-slate-700">Status</th>
                      <th className="px-5 py-3.5 font-semibold text-slate-700">Updated</th>
                      <th className="px-5 py-3.5 text-right font-semibold text-slate-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/20">
                    {users.map((user) => (
                      <tr key={user.id} className="transition-colors hover:bg-white/10">
                        <td className="px-5 py-4 font-medium text-slate-800">{user.name}</td>
                        <td className="px-5 py-4 text-slate-600">{user.email}</td>
                        <td className="px-5 py-4">
                          <span className="rounded-md border border-white/40 bg-white/30 px-2 py-1 text-xs font-medium text-slate-700">
                            {user.role}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {user.status === 'ACTIVE' ? (
                            <span className="badge-active">Active</span>
                          ) : (
                            <span className="badge-inactive">Inactive</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-slate-500">
                          {new Date(user.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEditModal(user)}
                              className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-white/30 hover:text-blue-600"
                              aria-label="Edit user"
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              onClick={() => handleToggleStatus(user)}
                              className={`rounded-lg p-2 transition-colors hover:bg-white/30 ${
                                user.status === 'ACTIVE'
                                  ? 'text-amber-600 hover:text-amber-700'
                                  : 'text-emerald-600 hover:text-emerald-700'
                              }`}
                              aria-label={user.status === 'ACTIVE' ? 'Deactivate user' : 'Activate user'}
                            >
                              {user.status === 'ACTIVE' ? <PowerOff size={16} /> : <Power size={16} />}
                            </button>
                            <button
                              onClick={() => handleSoftDelete(user)}
                              className="rounded-lg p-2 text-rose-600 transition-colors hover:bg-white/30 hover:text-rose-700"
                              aria-label="Soft delete user"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {meta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-white/30 bg-white/20 px-5 py-3">
                  <p className="text-xs text-slate-600">
                    Showing {users.length} of {meta.total} users
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page || 1) - 1 }))}
                      disabled={(filters.page || 1) <= 1}
                      className="rounded-lg border border-white/40 bg-white/30 p-2 text-slate-700 transition-colors hover:bg-white/45 disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="min-w-[4rem] text-center text-sm font-medium text-slate-700">
                      {filters.page || 1} / {meta.totalPages}
                    </span>
                    <button
                      onClick={() => setFilters((prev) => ({ ...prev, page: (prev.page || 1) + 1 }))}
                      disabled={(filters.page || 1) >= meta.totalPages}
                      className="rounded-lg border border-white/40 bg-white/30 p-2 text-slate-700 transition-colors hover:bg-white/45 disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingUser ? 'Edit user' : 'Create user'}
      >
        <UserForm
          user={editingUser}
          onSubmit={handleSubmit}
          onCancel={closeModal}
          isLoading={isSubmitting}
        />
      </Modal>
    </div>
  );
}
