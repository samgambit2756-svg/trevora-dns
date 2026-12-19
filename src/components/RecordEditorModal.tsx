import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { formatRecordFqdn, validateDnsRecordInput, VALIDATION_LIMITS } from '../lib/validation';
import type { DnsRecordItem, DnsRecordType } from '../types/dns';

const RECORD_TYPES: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'];

const PLACEHOLDERS: Record<DnsRecordType, string> = {
  A: '203.0.113.10',
  AAAA: '2001:db8::10',
  CNAME: 'edge.example.com',
  MX: 'mail.example.com',
  TXT: 'v=spf1 include:_spf.example.com ~all',
};

const HINTS: Record<DnsRecordType, string> = {
  A: 'Maps hostname to an IPv4 address.',
  AAAA: 'Maps hostname to an IPv6 address.',
  CNAME: 'Aliases hostname to another fully qualified domain name.',
  MX: 'Routes email to a mail server with numeric priority (lower wins).',
  TXT: 'Stores verification tokens, SPF policies, or arbitrary text metadata.',
};

interface RecordEditorModalProps {
  open: boolean;
  zoneFqdn: string;
  isExperimental: boolean;
  editingRecord: DnsRecordItem | null;
  onClose: () => void;
  onSave: (payload: {
    recordId?: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority: number;
    comment: string;
  }) => Promise<void>;
}

export function RecordEditorModal({
  open,
  zoneFqdn,
  isExperimental,
  editingRecord,
  onClose,
  onSave,
}: RecordEditorModalProps) {
  const [type, setType] = useState<DnsRecordType>('A');
  const [name, setName] = useState('@');
  const [value, setValue] = useState('');
  const [ttl, setTtl] = useState('3600');
  const [priority, setPriority] = useState('10');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setType(editingRecord.type);
      setName(editingRecord.name);
      setValue(editingRecord.value);
      setTtl(String(editingRecord.ttl));
      setPriority(String(editingRecord.priority || 10));
      setComment(editingRecord.comment || '');
    } else {
      setType('A');
      setName('@');
      setValue('');
      setTtl('3600');
      setPriority('10');
      setComment('');
    }
    setError(null);
  }, [open, editingRecord]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericTtl = Number.parseInt(ttl, 10);
    const numericPriority = type === 'MX' ? Number.parseInt(priority, 10) : 0;

    const validationError = validateDnsRecordInput({
      type,
      name,
      value,
      ttl: numericTtl,
      priority: numericPriority,
      comment,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        recordId: editingRecord?.id,
        type,
        name: name.trim().toLowerCase(),
        value: value.trim(),
        ttl: numericTtl,
        priority: numericPriority,
        comment: comment.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save DNS record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-editor-title"
    >
      <div className="w-full max-w-xl bg-[#0B1124] border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-800">
          <div>
            <p className={`text-xs font-medium mb-1 ${isExperimental ? 'text-[#9980FF]' : 'text-[#4F85FF]'}`}>
              {isExperimental ? 'Experimental Name Network record' : 'Public DNS blueprint record'}
            </p>
            <h2 id="record-editor-title" className="text-lg font-semibold text-white">
              {editingRecord ? 'Edit DNS record' : 'Add DNS record'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record editor"
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Record type</label>
            <div className="grid grid-cols-5 gap-1.5 p-1 bg-[#060A17] border border-slate-800 rounded-lg">
              {RECORD_TYPES.map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => {
                    setType(rt);
                    setError(null);
                  }}
                  className={`py-2 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                    type === rt
                      ? isExperimental
                        ? 'bg-[#7C5CFF] text-white'
                        : 'bg-[#2F6BFF] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {rt}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-2">{HINTS[type]}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="rec-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Host / Name
              </label>
              <input
                id="rec-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={VALIDATION_LIMITS.recordNameMax}
                placeholder="@, www, api, mail"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
                required
              />
              <p className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                {formatRecordFqdn(name, zoneFqdn)}
              </p>
            </div>

            <div>
              <label htmlFor="rec-ttl" className="block text-xs font-medium text-slate-300 mb-1.5">
                TTL (seconds)
              </label>
              <input
                id="rec-ttl"
                type="number"
                min={VALIDATION_LIMITS.ttlMin}
                max={VALIDATION_LIMITS.ttlMax}
                value={ttl}
                onChange={(e) => setTtl(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#060A17] border border-slate-700/70 rounded-lg text-white focus:border-[#4F85FF] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className={type === 'MX' ? 'grid grid-cols-1 sm:grid-cols-4 gap-4' : ''}>
            <div className={type === 'MX' ? 'sm:col-span-3' : ''}>
              <label htmlFor="rec-value" className="block text-xs font-medium text-slate-300 mb-1.5">
                Value / Target
              </label>
              {type === 'TXT' ? (
                <textarea
                  id="rec-value"
                  rows={3}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  maxLength={VALIDATION_LIMITS.recordValueMax}
                  placeholder={PLACEHOLDERS[type]}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none resize-none"
                  required
                />
              ) : (
                <input
                  id="rec-value"
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  maxLength={VALIDATION_LIMITS.recordValueMax}
                  placeholder={PLACEHOLDERS[type]}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
                  required
                />
              )}
            </div>

            {type === 'MX' && (
              <div>
                <label htmlFor="rec-priority" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Priority
                </label>
                <input
                  id="rec-priority"
                  type="number"
                  min={0}
                  max={65535}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#060A17] border border-slate-700/70 rounded-lg text-white focus:border-[#4F85FF] focus:outline-none"
                  required
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="rec-comment" className="block text-xs font-medium text-slate-300 mb-1.5">
              Note (optional)
            </label>
            <input
              id="rec-comment"
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={VALIDATION_LIMITS.recordCommentMax}
              placeholder="Primary ingress node, mail relay, ownership check..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
            />
          </div>

          {error && (
            <div className="px-3.5 py-2.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`px-5 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 ${
                isExperimental
                  ? 'bg-[#7C5CFF] hover:bg-[#9980FF]'
                  : 'bg-[#2F6BFF] hover:bg-[#4F85FF]'
              }`}
            >
              {saving ? 'Saving...' : editingRecord ? 'Save changes' : 'Add record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
