import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableErrorMessage } from '../lib/firestoreError';
import {
  deleteExpName,
  formatTimestamp,
  listAllExpNamesAdmin,
  listAllPublicDomainsAdmin,
  listAuditLogsAdmin,
  listNamespaces,
  listUsersAdmin,
  seedDefaultNamespaces,
  setUserRoleAdmin,
  updateExpNameStatusAdmin,
  upsertNamespace,
} from '../services/firestoreService';
import type {
  AuditLogEntry,
  ExperimentalName,
  ExperimentalNamespace,
  ExperimentalNameStatus,
  ManagedPublicDomain,
  UserProfile,
} from '../types/dns';

type AdminTab = 'names' | 'namespaces' | 'users' | 'audit';

export function AdminDashboardView() {
  const { firebaseUser, profile, isAdmin, signInWithGoogle } = useAuth();
  const [tab, setTab] = useState<AdminTab>('names');
  const [expNames, setExpNames] = useState<ExperimentalName[]>([]);
  const [publicDomains, setPublicDomains] = useState<ManagedPublicDomain[]>([]);
  const [namespaces, setNamespaces] = useState<ExperimentalNamespace[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add namespace form
  const [newTld, setNewTld] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMaxLen, setNewMaxLen] = useState('48');
  const [savingNs, setSavingNs] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [eList, pList, nsList, uList, logList] = await Promise.all([
        listAllExpNamesAdmin(),
        listAllPublicDomainsAdmin(),
        listNamespaces(),
        listUsersAdmin(),
        listAuditLogsAdmin(),
      ]);
      setExpNames(eList);
      setPublicDomains(pList);
      setNamespaces(nsList);
      setUsers(uList);
      setLogs(logList);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusChange = async (item: ExperimentalName, status: ExperimentalNameStatus) => {
    if (!firebaseUser) return;
    setError(null);
    try {
      await updateExpNameStatusAdmin({
        nameId: item.id,
        status,
        actorId: firebaseUser.uid,
        actorLabel: profile?.displayName || firebaseUser.displayName || 'Admin',
      });
      setExpNames((prev) => prev.map((n) => (n.id === item.id ? { ...n, status } : n)));
      setNotice(`Updated ${item.fqdn} to ${status}.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleDeleteExpName = async (item: ExperimentalName) => {
    if (!firebaseUser) return;
    try {
      await deleteExpName(
        item.id,
        firebaseUser.uid,
        profile?.displayName || firebaseUser.displayName || 'Admin',
      );
      setExpNames((prev) => prev.filter((n) => n.id !== item.id));
      setNotice(`Removed ${item.fqdn}.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleSeedNamespaces = async () => {
    setError(null);
    try {
      await seedDefaultNamespaces();
      const ns = await listNamespaces();
      setNamespaces(ns);
      setNotice('Default experimental namespaces synced to Firestore.');
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleAddNamespace = async (e: FormEvent) => {
    e.preventDefault();
    setSavingNs(true);
    setError(null);
    try {
      await upsertNamespace({
        tld: newTld,
        description: newDesc || 'Custom experimental namespace in TREVORA Name Network.',
        enabled: true,
        maxLabelLength: Number.parseInt(newMaxLen, 10) || 48,
      });
      setNewTld('');
      setNewDesc('');
      const ns = await listNamespaces();
      setNamespaces(ns);
      setNotice('Namespace saved.');
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSavingNs(false);
    }
  };

  const handleToggleNamespace = async (ns: ExperimentalNamespace) => {
    try {
      await upsertNamespace({
        tld: ns.tld,
        description: ns.description,
        enabled: !ns.enabled,
        maxLabelLength: ns.maxLabelLength,
      });
      setNamespaces((prev) =>
        prev.map((item) => (item.id === ns.id ? { ...item, enabled: !item.enabled } : item)),
      );
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleToggleUserRole = async (target: UserProfile) => {
    if (!firebaseUser) return;
    if (target.uid === firebaseUser.uid) {
      setError('You cannot remove your own administrator role from this screen.');
      return;
    }
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    try {
      await setUserRoleAdmin({
        targetUser: target,
        newRole: nextRole,
        actorId: firebaseUser.uid,
        actorLabel: profile?.displayName || firebaseUser.displayName || 'Admin',
      });
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u)));
      setNotice(`Updated ${target.displayName} to ${nextRole}.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto mt-8 bg-[#0B1124] border border-slate-800 rounded-xl p-10 text-center">
        <p className="text-xs font-medium text-[#9980FF] mb-2">Admin Console</p>
        <h2 className="text-xl font-display font-semibold text-white mb-3">
          Administrator sign-in required
        </h2>
        <p className="text-sm text-slate-400 mb-6">
          Sign in with an authorized administrator Google account to manage namespaces, users,
          registered names, and audit logs.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-8 bg-[#0B1124] border border-slate-800 rounded-xl p-10 text-center">
        <p className="text-xs font-medium text-amber-400 mb-2">Restricted area</p>
        <h2 className="text-xl font-display font-semibold text-white mb-3">
          Administrator access required
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Your account ({firebaseUser.email}) currently holds the standard member role. Database
          security rules block non-administrators from reading global user lists, modifying
          namespaces, or viewing audit logs.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white tracking-tight">
            Admin console
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Role-protected governance for experimental namespaces, user permissions, and audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0B1124] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh data</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs text-[#9980FF]">Experimental names</p>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
            {expNames.length}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs text-[#4F85FF]">Tracked public domains</p>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
            {publicDomains.length}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-400">Users</p>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
            {users.length}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-400">Audit entries</p>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
            {logs.length}
          </p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1124] border border-slate-800 rounded-lg w-fit">
        {(
          [
            ['names', 'Experimental Names'],
            ['namespaces', 'Namespaces'],
            ['users', 'Users & Roles'],
            ['audit', 'Audit Logs'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id ? 'bg-[#2F6BFF] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-4 py-2.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-2.5 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg">
          {notice}
        </div>
      )}

      {/* Names Tab */}
      {tab === 'names' && (
        <div className="overflow-x-auto bg-[#0B1124] border border-slate-800 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4">Hostname</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4 text-right">Records</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {expNames.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    No experimental names registered yet.
                  </td>
                </tr>
              ) : (
                expNames.map((item) => (
                  <tr key={item.id} className="hover:bg-[#0F1730]/50">
                    <td className="py-3 px-4 font-mono text-xs text-white">{item.fqdn}</td>
                    <td className="py-3 px-4 text-xs text-slate-300">{item.ownerDisplay}</td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-300 text-right tabular-nums">
                      {item.recordCount}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={item.status}
                        aria-label={`Status for ${item.fqdn}`}
                        onChange={(e) =>
                          void handleStatusChange(item, e.target.value as ExperimentalNameStatus)
                        }
                        className="text-xs bg-[#060A17] border border-slate-700 rounded-md px-2 py-1 text-slate-200 focus:outline-none"
                      >
                        <option value="active">active</option>
                        <option value="suspended">suspended</option>
                        <option value="reserved">reserved</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteExpName(item)}
                        aria-label={`Delete ${item.fqdn}`}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Namespaces Tab */}
      {tab === 'namespaces' && (
        <div className="space-y-5">
          <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-semibold text-white">Add or update experimental suffix</p>
              <button
                type="button"
                onClick={() => void handleSeedNamespaces()}
                className="text-xs text-[#9980FF] hover:text-white underline whitespace-nowrap self-start sm:self-auto"
              >
                Sync defaults (.trevora, .tvr, .netlab, .localmesh)
              </button>
            </div>
            <form onSubmit={handleAddNamespace} className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={newTld}
                onChange={(e) => setNewTld(e.target.value)}
                placeholder="orbit"
                className="md:col-span-3 h-10 px-3 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white"
                required
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description of namespace"
                className="md:col-span-5 h-10 px-3 text-sm bg-[#060A17] border border-slate-700/70 rounded-lg text-white"
              />
              <input
                type="number"
                min={8}
                max={48}
                value={newMaxLen}
                onChange={(e) => setNewMaxLen(e.target.value)}
                aria-label="Max label length"
                className="md:col-span-2 h-10 px-3 text-sm font-mono tabular-nums bg-[#060A17] border border-slate-700/70 rounded-lg text-white"
              />
              <button
                type="submit"
                disabled={savingNs}
                className="md:col-span-2 h-10 px-4 text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#9980FF] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingNs ? 'Saving...' : 'Save TLD'}</span>
              </button>
            </form>
          </div>

          <div className="overflow-x-auto bg-[#0B1124] border border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">Suffix</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Max length</th>
                  <th className="py-3 px-4 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {namespaces.map((ns) => (
                  <tr key={ns.id} className="hover:bg-[#0F1730]/50">
                    <td className="py-3 px-4 font-mono text-xs text-[#C5B7FF]">{ns.label}</td>
                    <td className="py-3 px-4 text-xs text-slate-300">{ns.description}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300 text-right tabular-nums">
                      {ns.maxLabelLength}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleNamespace(ns)}
                        className={`text-xs font-medium underline ${
                          ns.enabled ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {ns.enabled ? 'Enabled (disable)' : 'Disabled (enable)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="overflow-x-auto bg-[#0B1124] border border-slate-800 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {users.map((u) => (
                <tr key={u.uid} className="hover:bg-[#0F1730]/50">
                  <td className="py-3 px-4 text-xs font-medium text-white">{u.displayName}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-300">{u.email}</td>
                  <td className="py-3 px-4 text-xs text-slate-300">{u.role}</td>
                  <td className="py-3 px-4 text-right">
                    {u.uid === firebaseUser.uid ? (
                      <span className="text-xs text-slate-500">Current user</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleToggleUserRole(u)}
                        className="text-xs font-medium text-[#4F85FF] hover:text-white underline whitespace-nowrap"
                      >
                        {u.role === 'admin' ? 'Demote to member' : 'Grant admin'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === 'audit' && (
        <div className="overflow-x-auto bg-[#0B1124] border border-slate-800 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#0F1730]/50">
                    <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap tabular-nums">
                      {formatTimestamp(entry.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                      {entry.actorLabel}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#4F85FF] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{entry.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
