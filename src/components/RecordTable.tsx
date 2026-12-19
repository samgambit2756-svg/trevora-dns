import { Pencil, Trash2 } from 'lucide-react';
import type { DnsRecordItem, DnsVerifyResultItem } from '../types/dns';

interface RecordTableProps {
  records: DnsRecordItem[];
  loading: boolean;
  canEdit: boolean;
  verificationMap?: Record<string, DnsVerifyResultItem>;
  onEdit: (record: DnsRecordItem) => void;
  onDelete: (record: DnsRecordItem) => void;
  onAddFirst: () => void;
}

const STATUS_STYLE: Record<DnsVerifyResultItem['status'], string> = {
  matched: 'text-emerald-400',
  mismatch: 'text-amber-400',
  not_published: 'text-slate-400',
  error: 'text-rose-400',
};

const STATUS_LABEL: Record<DnsVerifyResultItem['status'], string> = {
  matched: 'Matched live DNS',
  mismatch: 'Mismatch',
  not_published: 'Not published',
  error: 'Lookup error',
};

export function RecordTable({
  records,
  loading,
  canEdit,
  verificationMap,
  onEdit,
  onDelete,
  onAddFirst,
}: RecordTableProps) {
  if (loading) {
    return (
      <div className="space-y-2 py-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-11 rounded-lg bg-[#0F1730]/70 animate-pulse" />
        ))}
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="py-12 px-6 text-center border border-dashed border-slate-700/70 rounded-xl bg-[#060A17]/40">
        <p className="text-sm font-medium text-white mb-1">No DNS records yet</p>
        <p className="text-xs text-slate-400 mb-5 max-w-sm mx-auto">
          Add A, AAAA, CNAME, MX, or TXT records to define how this hostname resolves.
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={onAddFirst}
            className="px-4 py-2 text-xs font-medium text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
          >
            Add first record
          </button>
        )}
      </div>
    );
  }

  const showVerification = Boolean(verificationMap && Object.keys(verificationMap).length > 0);

  return (
    <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#060A17]/60">
      <table className="w-full text-left border-collapse min-w-[640px]">
        <thead>
          <tr className="border-b border-slate-800 text-[12px] font-medium text-slate-400">
            <th className="py-3 px-4 w-20">Type</th>
            <th className="py-3 px-4 w-36">Host</th>
            <th className="py-3 px-4">Value</th>
            <th className="py-3 px-4 text-right w-24">TTL</th>
            <th className="py-3 px-4 text-right w-24">Priority</th>
            {showVerification && <th className="py-3 px-4 w-40">Live check</th>}
            {canEdit && <th className="py-3 px-4 text-right w-24">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70 text-sm">
          {records.map((rec) => {
            const verify = verificationMap?.[rec.id];
            return (
              <tr key={rec.id} className="hover:bg-[#0F1730]/60 transition-colors">
                <td className="py-3 px-4 font-mono text-xs font-semibold text-[#4F85FF]">
                  {rec.type}
                </td>
                <td className="py-3 px-4 font-mono text-xs text-white truncate max-w-[160px]" title={rec.name}>
                  {rec.name}
                </td>
                <td className="py-3 px-4">
                  <div className="font-mono text-xs text-slate-200 break-all">{rec.value}</div>
                  {rec.comment && (
                    <div className="text-[11px] text-slate-400 mt-0.5">{rec.comment}</div>
                  )}
                  {verify && verify.observed.length > 0 && verify.status === 'mismatch' && (
                    <div className="text-[11px] font-mono text-amber-300/90 mt-1 break-all">
                      Observed: {verify.observed.join(', ')}
                    </div>
                  )}
                </td>
                <td className="py-3 px-4 font-mono text-xs text-slate-300 text-right tabular-nums">
                  {rec.ttl}
                </td>
                <td className="py-3 px-4 font-mono text-xs text-slate-300 text-right tabular-nums">
                  {rec.type === 'MX' ? rec.priority : '—'}
                </td>
                {showVerification && (
                  <td className="py-3 px-4 text-xs">
                    {verify ? (
                      <span className={STATUS_STYLE[verify.status]} title={verify.detail}>
                        {STATUS_LABEL[verify.status]}
                      </span>
                    ) : (
                      <span className="text-slate-500">Not checked</span>
                    )}
                  </td>
                )}
                {canEdit && (
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(rec)}
                        aria-label={`Edit ${rec.type} record ${rec.name}`}
                        className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-md transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(rec)}
                        aria-label={`Delete ${rec.type} record ${rec.name}`}
                        className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
