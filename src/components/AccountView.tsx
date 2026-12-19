import { useEffect, useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableErrorMessage } from '../lib/firestoreError';
import { VALIDATION_LIMITS } from '../lib/validation';

export function AccountView() {
  const { firebaseUser, profile, isAdmin, authError, signInWithGoogle, logout, updateDisplayName } =
    useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName || firebaseUser?.displayName || '');
  }, [profile, firebaseUser]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      await updateDisplayName(displayName);
      setFeedback('Display name updated.');
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto mt-8 bg-[#0B1124] border border-slate-800 rounded-xl p-10 text-center space-y-5">
        <div>
          <p className="text-xs font-medium text-[#4F85FF] mb-2">Authentication</p>
          <h2 className="text-xl font-display font-semibold text-white mb-2">
            Sign in to TREVORA DNS
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Authentication uses Firebase Auth with Google Sign-In. Every user account receives
            isolated read/write permissions enforced directly by Firestore Security Rules.
          </p>
        </div>
        {authError && (
          <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg px-4 py-2.5">
            {authError}
          </p>
        )}
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-6 py-2.5 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2 className="text-2xl font-display font-bold text-white tracking-tight">
          Account &amp; authentication
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Manage your profile identity and inspect active access permissions.
        </p>
      </div>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <p className="text-base font-semibold text-white">
              {profile?.displayName || firebaseUser.displayName || 'Account'}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              {firebaseUser.email}
              <span aria-hidden="true"> · </span>
              <span>{firebaseUser.emailVerified ? 'Verified email' : 'Unverified email'}</span>
              <span aria-hidden="true"> · </span>
              <span className={isAdmin ? 'text-[#9980FF]' : 'text-[#4F85FF]'}>
                {isAdmin ? 'Administrator role' : 'Member role'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={VALIDATION_LIMITS.displayNameMax}
              className="w-full max-w-md h-11 px-3.5 text-sm bg-[#060A17] border border-slate-700/70 rounded-lg text-white focus:border-[#4F85FF] focus:outline-none"
              required
            />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-300 mb-1">Firebase UID</p>
            <p className="font-mono text-xs text-slate-400 break-all">{firebaseUser.uid}</p>
          </div>

          {error && (
            <div className="px-4 py-2.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg">
              {error}
            </div>
          )}
          {feedback && (
            <div className="px-4 py-2.5 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>
      </section>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-3">
        <h3 className="text-base font-display font-semibold text-white">
          Security &amp; authorization model
        </h3>
        <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
          <li>
            Your email address is stored solely inside{' '}
            <code className="font-mono text-slate-100">/users/{'{uid}'}</code> and is blocked from
            reads by other accounts.
          </li>
          <li>
            Role escalation is prevented at the database rule layer — users cannot assign or modify
            their own <code className="font-mono text-slate-100">role</code> field.
          </li>
          <li>
            Additional login providers (such as email/password or enterprise SSO) can be enabled
            directly inside the Firebase Console Authentication settings.
          </li>
        </ul>
      </section>
    </div>
  );
}
