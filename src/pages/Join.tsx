import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { Logo } from '../components/ui';
import { isValidCode, loadIdentity, makeGuest, normalizeCode, saveIdentity, sessionTitle } from '../lib/session';

export default function Join() {
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState(normalizeCode(params.code ?? ''));
  const [name, setName] = useState<string>(
    (location.state as { name?: string } | null)?.name || localStorage.getItem('nexus:name') || '',
  );
  const valid = isValidCode(code);
  const title = valid ? sessionTitle(code) : null;

  // If this tab already has an identity for the session, go straight back in.
  useEffect(() => {
    if (valid && loadIdentity(code)) navigate(`/s/${code}`, { replace: true });
  }, [code, valid, navigate]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (name.trim()) localStorage.setItem('nexus:name', name.trim());
    saveIdentity(code, makeGuest(name || 'Guest'));
    navigate(`/s/${code}`);
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-5 py-10">
      <Logo className="mb-8 text-lg" />
      <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-5 p-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">You're invited to join</p>
          <h1 className="mt-1 text-xl font-semibold">{title ?? 'A connected session'}</h1>
        </div>

        <div>
          <label className="label" htmlFor="code">Session code</label>
          <input
            id="code"
            className="input text-center font-mono text-xl uppercase tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            placeholder="ABC123"
            autoComplete="off"
          />
        </div>

        {valid && !title && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle size={16} className="shrink-0" />
            <span>
              This session isn't on this browser yet. In this frontend-only prototype, sessions sync between tabs of the
              same browser. You can still join, and the session will sync once the host's tab is open.
            </span>
          </div>
        )}

        <div>
          <label className="label" htmlFor="name">Your name</label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Alex Kim"
            autoFocus
          />
        </div>

        <button className="btn-success w-full py-2.5" disabled={!valid}>
          Join as guest <ArrowRight size={16} />
        </button>
        <Link to="/" className="flex items-center justify-center gap-1 text-xs text-slate-400 hover:text-slate-600">
          <ArrowLeft size={13} /> Back to start
        </Link>
      </form>
    </div>
  );
}
