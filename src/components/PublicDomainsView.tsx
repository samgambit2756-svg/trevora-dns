import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableErrorMessage } from '../lib/firestoreError';
import { generateBindZoneFile, isValidPublicDomain, normalizeDomain } from '../lib/validation';
import { verifyPublicDnsRecords } from '../services/dnsApi';
import {
  addPublicDomain,
  deletePublicDomain,
  deleteZoneRecord,
  listMyPublicDomains,
  listZoneRecords,
  saveZoneRecord,
  updatePublicDomainVerification,
} from '../services/firestoreService';
import type {
  DnsRecordItem,
  DnsRecordType,
  DnsVerifyResultItem,
  ManagedPublicDomain,
} from '../types/dns';
import { RecordEditorModal } from './RecordEditorModal';
import { RecordTable } from './RecordTable';

export function PublicDomainsView() {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const [domains, setDomains] = useState<ManagedPublicDomain[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [records, setRecords] = useState<DnsRecordItem[]>([]);
  const [loadingDomains, setLoadingDomains] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [newDomain, setNewDomain] = useState('');
  const [registrarNote, setRegistrarNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationMap, setVerificationMap] = useState<Record<string, DnsVerifyResultItem>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DnsRecordItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedDomain = domains.find((d) => d.id === selectedId) || null;

  const loadDomains = useCallback(async () => {
    if (!firebaseUser) {
      setDomains([]);
      setLoadingDomains(false);
      return;
    }
    setLoadingDomains(true);
    try {
      const list = await listMyPublicDomains(firebaseUser.uid);
      setDomains(list);
      setSelectedId((prev) => (prev && list.some((d) => d.id === prev) ? prev : list[0]?.id || null));
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setLoadingDomains(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadDomains();
  }, [loadDomains]);

  useEffect(() => {
    if (!selectedId || !firebaseUser) {
      setRecords([]);
      setVerificationMap({});
      return;
    }
    let active = true;
    setLoadingRecords(true);
    setVerificationMap({});
    listZoneRecords('publicDomains', selectedId)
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

  const handleAddDomain = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    const clean = normalizeDomain(newDomain);
    if (!isValidPublicDomain(clean)) {
      setError('Enter a valid public domain name (e.g., example.com).');
      return;
    }
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const created = await addPublicDomain({
        fqdn: clean,
        registrarNote,
        ownerId: firebaseUser.uid,
        ownerLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setDomains((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setNewDomain('');
      setRegistrarNote('');
      setNotice(`Added ${clean} blueprint. Add DNS records below to run live verification.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteDomain = async (domain: ManagedPublicDomain) => {
    if (!firebaseUser) return;
    setError(null);
    try {
      await deletePublicDomain(
        domain.id,
        firebaseUser.uid,
        profile?.displayName || firebaseUser.displayName || 'Member',
      );
      setDomains((prev) => prev.filter((d) => d.id !== domain.id));
      if (selectedId === domain.id) setSelectedId(null);
      setNotice(`Removed ${domain.fqdn} from your workspace.`);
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
    if (!firebaseUser || !selectedDomain) return;
    const saved = await saveZoneRecord({
      parentCollection: 'publicDomains',
      parentId: selectedDomain.id,
      ownerId: firebaseUser.uid,
      actorLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      ...payload,
    });
    if (payload.recordId) {
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)));
    } else {
      setRecords((prev) => [...prev, saved]);
      setDomains((prev) =>
        prev.map((d) =>
          d.id === selectedDomain.id ? { ...d, recordCount: (d.recordCount || 0) + 1 } : d,
        ),
      );
    }
    setNotice(`Saved ${saved.type} record for ${saved.name}.`);
  };

  const handleDeleteRecord = async (rec: DnsRecordItem) => {
    if (!firebaseUser || !selectedDomain) return;
    setError(null);
    try {
      await deleteZoneRecord({
        parentCollection: 'publicDomains',
        parentId: selectedDomain.id,
        recordId: rec.id,
        actorId: firebaseUser.uid,
        actorLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setRecords((prev) => prev.filter((r) => r.id !== rec.id));
      setDomains((prev) =>
        prev.map((d) =>
          d.id === selectedDomain.id
            ? { ...d, recordCount: Math.max(0, (d.recordCount || 0) - 1) }
            : d,
        ),
      );
    } catch (err) {
      setError(getReadableErrorMessage(err));
    }
  };

  const handleVerifyLive = async () => {
    if (!selectedDomain || records.length === 0) return;
    setVerifying(true);
    setError(null);
    setNotice(null);
    try {
      const result = await verifyPublicDnsRecords(
        selectedDomain.fqdn,
        records.map((r) => ({ id: r.id, type: r.type, name: r.name, value: r.value })),
      );
      const nextMap: Record<string, DnsVerifyResultItem> = {};
      for (const item of result.results) nextMap[item.id] = item;
      setVerificationMap(nextMap);

      await updatePublicDomainVerification({
        domainId: selectedDomain.id,
        verificationStatus: result.overallStatus,
        lastCheckedAt: result.checkedAt,
        nameservers: selectedDomain.nameservers || [],
      });

      setDomains((prev) =>
        prev.map((d) =>
          d.id === selectedDomain.id
            ? {
                ...d,
                verificationStatus: result.overallStatus,
                lastCheckedAt: result.checkedAt,
              }
            : d,
        ),
      );

      const matched = result.results.filter((r) => r.status === 'matched').length;
      setNotice(
        `Live DNS check finished: ${matched}/${result.results.length} record(s) matched global DNS.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleExportBind = () => {
    if (!selectedDomain) return;
    const zoneText = generateBindZoneFile(selectedDomain.fqdn, records, false);
    const blob = new Blob([zoneText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedDomain.fqdn}.zone`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!firebaseUser) {
    return (
      <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto mt-8">
        <p className="text-xs font-medium text-[#4F85FF] mb-2">TREVORA Domains</p>
        <h2 className="text-xl font-display font-semibold text-white mb-3">
          Sign in to manage public DNS blueprints
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed mb-6">
          Track domains you own, edit A, AAAA, CNAME, MX, and TXT records, export BIND zone files,
          and verify records against live global DNS resolvers.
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-display font-bold text-white tracking-tight">
          Public domain zones
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Scope: Public internet DNS blueprints. Editing records here does not alter your registrar
          until you import the exported zone at your DNS host.
        </p>
      </div>

      {/* Add Domain Form */}
      <form
        onSubmit={handleAddDomain}
        className="bg-[#0B1124] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row gap-3"
      >
        <input
          type="text"
          value={newDomain}
          onChange={(e) => setNewDomain(e.target.value)}
          placeholder="Track a public domain (e.g., example.com)"
          className="flex-1 h-11 px-3.5 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
          required
        />
        <input
          type="text"
          value={registrarNote}
          onChange={(e) => setRegistrarNote(e.target.value)}
          placeholder="Registrar note (optional)"
          maxLength={120}
          className="md:w-56 h-11 px-3.5 text-sm bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding}
          className="h-11 px-5 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          <span>{adding ? 'Adding...' : 'Add domain'}</span>
        </button>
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
        {/* Domain List */}
        <aside className="lg:col-span-4 bg-[#0B1124] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 text-xs font-medium text-slate-400">
            Tracked domains ({domains.length})
          </div>
          {loadingDomains ? (
            <div className="p-4 space-y-2">
              <div className="h-11 rounded-lg bg-[#0F1730]/70 animate-pulse" />
              <div className="h-11 rounded-lg bg-[#0F1730]/70 animate-pulse" />
            </div>
          ) : domains.length === 0 ? (
            <p className="p-5 text-xs text-slate-400">No public domains added yet.</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {domains.map((domain) => {
                const active = domain.id === selectedId;
                return (
                  <li key={domain.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(domain.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        active ? 'bg-[#2F6BFF]/15 text-white' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <p className="font-mono text-sm font-medium truncate">{domain.fqdn}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {domain.recordCount} records · {domain.verificationStatus}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Active Zone Editor */}
        <section className="lg:col-span-8 bg-[#0B1124] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          {!selectedDomain ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Select or add a public domain to manage its A, AAAA, CNAME, MX, and TXT records.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#4F85FF] mb-1">Public DNS zone blueprint</p>
                  <h3 className="text-xl font-mono font-semibold text-white truncate">
                    {selectedDomain.fqdn}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    Status: {selectedDomain.verificationStatus}
                    {selectedDomain.registrarNote ? ` · ${selectedDomain.registrarNote}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={verifying || records.length === 0}
                    onClick={() => void handleVerifyLive()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#060A17] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                    <span>{verifying ? 'Verifying...' : 'Verify live DNS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBind}
                    disabled={records.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#060A17] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export BIND</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecord(null);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add record</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteDomain(selectedDomain)}
                    aria-label={`Remove ${selectedDomain.fqdn}`}
                    className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <RecordTable
                records={records}
                loading={loadingRecords}
                canEdit={true}
                verificationMap={verificationMap}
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
        </section>
      </div>

      <RecordEditorModal
        open={modalOpen}
        zoneFqdn={selectedDomain?.fqdn || 'example.com'}
        isExperimental={false}
        editingRecord={editingRecord}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveRecord}
      />
    </div>
  );
}
