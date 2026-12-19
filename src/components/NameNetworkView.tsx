import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, Download, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableErrorMessage } from '../lib/firestoreError';
import { generateBindZoneFile, isValidExpLabel } from '../lib/validation';
import {
  deleteExpName,
  deleteZoneRecord,
  listMyExpNames,
  listNamespaces,
  listZoneRecords,
  registerExpName,
  saveZoneRecord,
} from '../services/firestoreService';
import type {
  DnsRecordItem,
  DnsRecordType,
  ExperimentalName,
  ExperimentalNamespace,
} from '../types/dns';
import { RecordEditorModal } from './RecordEditorModal';
import { RecordTable } from './RecordTable';

export function NameNetworkView() {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const [namespaces, setNamespaces] = useState<ExperimentalNamespace[]>([]);
  const [names, setNames] = useState<ExperimentalName[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [records, setRecords] = useState<DnsRecordItem[]>([]);
  const [loadingNames, setLoadingNames] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [label, setLabel] = useState('');
  const [tld, setTld] = useState('trevora');
  const [description, setDescription] = useState('');
  const [registering, setRegistering] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DnsRecordItem | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedName = names.find((n) => n.id === selectedId) || null;

  const loadInitial = useCallback(async () => {
    setLoadingNames(true);
    try {
      const nsList = await listNamespaces();
      const enabled = nsList.filter((n) => n.enabled);
      setNamespaces(enabled);
      if (enabled.length > 0 && !enabled.some((n) => n.tld === tld)) {
        setTld(enabled[0].tld);
      }
      if (firebaseUser) {
        const myNames = await listMyExpNames(firebaseUser.uid);
        setNames(myNames);
        setSelectedId((prev) =>
          prev && myNames.some((n) => n.id === prev) ? prev : myNames[0]?.id || null,
        );
      } else {
        setNames([]);
      }
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setLoadingNames(false);
    }
  }, [firebaseUser, tld]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedId || !firebaseUser) {
      setRecords([]);
      return;
    }
    let active = true;
    setLoadingRecords(true);
    listZoneRecords('expNames', selectedId)
      .then((list) => {
        if (active) setRecords(list);
      })
      .catch((err) => {
        if (active) setError(getReadableErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingRecords(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, firebaseUser]);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    const cleanLabel = label.trim().toLowerCase();
    if (!isValidExpLabel(cleanLabel)) {
      setError('Label must be 2–48 lowercase letters, digits, or internal hyphens.');
      return;
    }
    setRegistering(true);
    setError(null);
    setNotice(null);
    try {
      const created = await registerExpName({
        label: cleanLabel,
        tld,
        description,
        ownerId: firebaseUser.uid,
        ownerDisplay: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setNames((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setLabel('');
      setDescription('');
      setNotice(`Registered ${created.fqdn} inside TREVORA Name Network (non-ICANN).`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setRegistering(false);
    }
  };

  const handleDeleteName = async (item: ExperimentalName) => {
    if (!firebaseUser) return;
    setError(null);
    try {
      await deleteExpName(
        item.id,
        firebaseUser.uid,
        profile?.displayName || firebaseUser.displayName || 'Member',
      );
      setNames((prev) => prev.filter((n) => n.id !== item.id));
      if (selectedId === item.id) setSelectedId(null);
      setNotice(`Deleted ${item.fqdn} from TREVORA Name Network.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleSaveRecord = async (payload: {
    recordId?: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority: number;
    comment: string;
  }) => {
    if (!firebaseUser || !selectedName) return;
    const saved = await saveZoneRecord({
      parentCollection: 'expNames',
      parentId: selectedName.id,
      ownerId: firebaseUser.uid,
      actorLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      ...payload,
    });
    if (payload.recordId) {
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)));
    } else {
      setRecords((prev) => [...prev, saved]);
      setNames((prev) =>
        prev.map((n) =>
          n.id === selectedName.id ? { ...n, recordCount: (n.recordCount || 0) + 1 } : n,
        ),
      );
    }
    setNotice(`Saved ${saved.type} record on ${selectedName.fqdn}.`);
  };

  const handleDeleteRecord = async (rec: DnsRecordItem) => {
    if (!firebaseUser || !selectedName) return;
    try {
      await deleteZoneRecord({
        parentCollection: 'expNames',
        parentId: selectedName.id,
        recordId: rec.id,
        actorId: firebaseUser.uid,
        actorLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setRecords((prev) => prev.filter((r) => r.id !== rec.id));
      setNames((prev) =>
        prev.map((n) =>
          n.id === selectedName.id
            ? { ...n, recordCount: Math.max(0, (n.recordCount || 0) - 1) }
            : n,
        ),
      );
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const resolutionPayload = selectedName
    ? JSON.stringify(
        {
          scope: 'trevora-experimental-db',
          globalIcannRegistered: false,
          fqdn: selectedName.fqdn,
          status: selectedName.status,
          owner: selectedName.ownerDisplay,
          records: records.map((r) => ({
            type: r.type,
            name: r.name,
            value: r.value,
            ttl: r.ttl,
            ...(r.type === 'MX' ? { priority: r.priority } : {}),
          })),
        },
        null,
        2,
      )
    : '';

  const handleCopyJson = async () => {
    if (!resolutionPayload) return;
    await navigator.clipboard.writeText(resolutionPayload);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleExportBind = () => {
    if (!selectedName) return;
    const text = generateBindZoneFile(selectedName.fqdn, records, true);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedName.fqdn}.experimental.zone`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!firebaseUser) {
    return (
      <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto mt-8">
        <p className="text-xs font-medium text-[#9980FF] mb-2">TREVORA Name Network</p>
        <h2 className="text-xl font-display font-semibold text-white mb-3">
          Sign in to register experimental custom names
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed mb-6">
          Claim unique names under .trevora, .tvr, .netlab, or .localmesh stored inside TREVORA&apos;s
          own database. These names are experimental and are not globally registered ICANN domains.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#7C5CFF] hover:bg-[#9980FF] rounded-lg transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#9980FF] mb-1">
          Experimental namespace · Non-ICANN internal database
        </p>
        <h2 className="text-2xl font-display font-bold text-white tracking-tight">
          TREVORA Name Network
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Names registered here exist strictly inside TREVORA&apos;s Firestore registry. Standard web
          browsers will not resolve them without a custom TREVORA-aware client or resolver.
        </p>
      </div>

      {/* Registration Form */}
      <form
        onSubmit={handleRegister}
        className="bg-[#0B1124] border border-slate-800 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex items-center bg-[#060A17] border border-slate-700/70 rounded-lg overflow-hidden focus-within:border-[#9980FF]">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="my-service"
              maxLength={48}
              className="flex-1 h-11 px-3.5 text-sm font-mono bg-transparent text-white placeholder-slate-500 focus:outline-none min-w-0"
              required
            />
            <span className="text-slate-500 font-mono text-sm select-none">.</span>
            <select
              value={tld}
              onChange={(e) => setTld(e.target.value)}
              aria-label="Experimental suffix"
              className="h-11 px-3 text-sm font-mono bg-[#0F1730] text-[#C5B7FF] border-l border-slate-800 focus:outline-none"
            >
              {(namespaces.length > 0 ? namespaces : [{ tld: 'trevora' }, { tld: 'tvr' }, { tld: 'netlab' }, { tld: 'localmesh' }]).map((ns) => (
                <option key={ns.tld} value={ns.tld}>
                  {ns.tld}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Purpose / lab note (optional)"
            maxLength={280}
            className="md:w-64 h-11 px-3.5 text-sm bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#9980FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={registering}
            className="h-11 px-5 text-sm font-semibold text-white bg-[#7C5CFF] hover:bg-[#9980FF] rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{registering ? 'Registering...' : 'Register name'}</span>
          </button>
        </div>
      </form>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#0B1124] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 text-xs font-medium text-slate-400">
            Your experimental names ({names.length})
          </div>
          {loadingNames ? (
            <div className="p-4 space-y-2">
              <div className="h-11 rounded-lg bg-[#0F1730]/70 animate-pulse" />
              <div className="h-11 rounded-lg bg-[#0F1730]/70 animate-pulse" />
            </div>
          ) : names.length === 0 ? (
            <p className="p-5 text-xs text-slate-400">No experimental names claimed yet.</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {names.map((item) => {
                const active = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        active ? 'bg-[#7C5CFF]/15 text-white' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <p className="font-mono text-sm font-medium truncate">{item.fqdn}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {item.recordCount} records · {item.status}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="lg:col-span-8 space-y-6">
          <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            {!selectedName ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Select or register an experimental name to edit its records and inspect its JSON
                resolution payload.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#9980FF] mb-1">
                      Experimental registry entry · Not global DNS
                    </p>
                    <h3 className="text-xl font-mono font-semibold text-white truncate">
                      {selectedName.fqdn}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Status: {selectedName.status}
                      {selectedName.description ? ` · ${selectedName.description}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportBind}
                      disabled={records.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#060A17] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export zone</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedName.status !== 'active'}
                      onClick={() => {
                        setEditingRecord(null);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#9980FF] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add record</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteName(selectedName)}
                      aria-label={`Delete ${selectedName.fqdn}`}
                      className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {selectedName.status !== 'active' && (
                  <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-4 py-2.5">
                    This experimental name is currently {selectedName.status}. Record edits are
                    locked until an administrator restores it to active status.
                  </p>
                )}

                <RecordTable
                  records={records}
                  loading={loadingRecords}
                  canEdit={selectedName.status === 'active'}
                  onEdit={(rec) => {
                    setEditingRecord(rec);
                    setModalOpen(true);
                  }}
                  onDelete={(rec) => void handleDeleteRecord(rec)}
                  onAddFirst={() => {
                    setEditingRecord(null);
                    setModalOpen(true);
                  }}
                />
              </>
            )}
          </div>

          {selectedName && (
            <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    Internal resolution JSON preview
                  </h4>
                  <p className="text-xs text-slate-400">
                    Structured payload a custom TREVORA client receives from Firestore.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-[#060A17] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-200 bg-[#060A17] border border-slate-800 rounded-lg overflow-x-auto leading-relaxed">
                {resolutionPayload}
              </pre>
            </div>
          )}
        </section>
      </div>

      <RecordEditorModal
        open={modalOpen}
        zoneFqdn={selectedName?.fqdn || 'demo.trevora'}
        isExperimental={true}
        editingRecord={editingRecord}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveRecord}
      />
    </div>
  );
}
