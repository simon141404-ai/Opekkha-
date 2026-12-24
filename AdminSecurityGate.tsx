import React, { useEffect, useState } from 'react';
import {
  getIdTokenResult,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider, isStrictSuperAdmin } from '../../firebase';
import { UserProfile } from '../../types';
import { downloadTextFile } from '../../utils/cmsUtils';
import { copyText, toBnNum } from '../../utils/helpers';

export const ADMIN_SECURITY_STORAGE_KEY = 'opekkha_admin_security_state';
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

export interface AdminSecurityState {
  pinHash?: string;
  recoveryHashes?: string[];
  failedAttempts: number;
  lockoutUntil?: number;
  suspiciousAttempts: number;
  lastFailedAt?: string;
  sessionTimeoutMinutes: number;
}

const DEFAULT_SECURITY_STATE: AdminSecurityState = {
  failedAttempts: 0,
  suspiciousAttempts: 0,
  sessionTimeoutMinutes: 30,
};

export function loadAdminSecurityState(): AdminSecurityState {
  try {
    const raw = localStorage.getItem(ADMIN_SECURITY_STORAGE_KEY);
    if (!raw) return DEFAULT_SECURITY_STATE;
    return { ...DEFAULT_SECURITY_STATE, ...(JSON.parse(raw) as Partial<AdminSecurityState>) };
  } catch {
    return DEFAULT_SECURITY_STATE;
  }
}

export function saveAdminSecurityState(next: AdminSecurityState): void {
  try {
    localStorage.setItem(ADMIN_SECURITY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function resetAdminPinHash(): void {
  const cur = loadAdminSecurityState();
  saveAdminSecurityState({
    ...cur,
    pinHash: undefined,
    recoveryHashes: undefined,
    failedAttempts: 0,
    lockoutUntil: undefined,
  });
}

async function sha256Hex(input: string): Promise<string> {
  const salted = `opekkha_super_admin_v1::${input.trim()}`;
  const data = new TextEncoder().encode(salted);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRecoveryCodes(): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes: string[] = [];
  for (let i = 0; i < 4; i++) {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    const raw = Array.from(buf, (v) => chars[v % chars.length]).join('');
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

interface AdminSecurityGateProps {
  user: UserProfile | null;
  isAdmin: boolean;
  emailVerified: boolean;
  onUnlocked: () => void;
  onBackHome: () => void;
  onLogSecurityEvent: (action: string, target: string, severity?: 'info' | 'warning' | 'security') => void;
  onNotify: (msg: string) => void;
}

export const AdminSecurityGate: React.FC<AdminSecurityGateProps> = ({
  user,
  isAdmin,
  emailVerified,
  onUnlocked,
  onBackHome,
  onLogSecurityEvent,
  onNotify,
}) => {
  const [secState, setSecState] = useState<AdminSecurityState>(() => loadAdminSecurityState());
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 2FA PIN setup / verify state
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [newlyGeneratedCodes, setNewlyGeneratedCodes] = useState<string[] | null>(null);

  // Live lockout countdown
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lockoutRemainingSec = secState.lockoutUntil
    ? Math.max(0, Math.ceil((secState.lockoutUntil - nowMs) / 1000))
    : 0;
  const isLockedOut = lockoutRemainingSec > 0;

  useEffect(() => {
    if (!secState.lockoutUntil || secState.lockoutUntil <= Date.now()) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [secState.lockoutUntil]);

  // Log unauthorized signed-in attempt once
  useEffect(() => {
    if (user && !isAdmin) {
      const cur = loadAdminSecurityState();
      const updated: AdminSecurityState = {
        ...cur,
        suspiciousAttempts: cur.suspiciousAttempts + 1,
        lastFailedAt: new Date().toISOString(),
      };
      saveAdminSecurityState(updated);
      setSecState(updated);
      onLogSecurityEvent('Blocked Admin Access', user.email || user.uid, 'security');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isAdmin]);

  const recordFailure = (reason: string) => {
    const cur = loadAdminSecurityState();
    const nextAttempts = cur.failedAttempts + 1;
    const shouldLock = nextAttempts >= MAX_ATTEMPTS;
    const updated: AdminSecurityState = {
      ...cur,
      failedAttempts: shouldLock ? 0 : nextAttempts,
      suspiciousAttempts: cur.suspiciousAttempts + 1,
      lockoutUntil: shouldLock ? Date.now() + LOCKOUT_MS : cur.lockoutUntil,
      lastFailedAt: new Date().toISOString(),
    };
    saveAdminSecurityState(updated);
    setSecState(updated);
    setNowMs(Date.now());
    onLogSecurityEvent(shouldLock ? 'Admin Lockout (5m)' : 'Failed Admin Attempt', reason, 'security');
    if (shouldLock) {
      setErrorMsg('পরপর ৫ বার ভুল চেষ্টার কারণে নিরাপত্তার জন্য ৫ মিনিটের জন্য লগইন লক করা হয়েছে।');
    }
  };

  const resetAttempts = () => {
    const cur = loadAdminSecurityState();
    const updated: AdminSecurityState = { ...cur, failedAttempts: 0, lockoutUntil: undefined };
    saveAdminSecurityState(updated);
    setSecState(updated);
  };

  const handleGoogleLogin = async () => {
    if (isLockedOut) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const tokenRes = await getIdTokenResult(cred.user, true);
      const ok = isStrictSuperAdmin(cred.user, tokenRes.signInProvider);
      if (!ok) {
        recordFailure(`${cred.user.email || 'unknown'} (${tokenRes.signInProvider || 'no-provider'})`);
        await signOut(auth);
        setErrorMsg(
          'প্রবেশাধিকার সংরক্ষিত: শুধুমাত্র যাচাইকৃত নির্ধারিত Google অ্যাকাউন্ট দিয়েই Admin Dashboard-এ প্রবেশ করা যাবে।'
        );
        return;
      }
      resetAttempts();
      onNotify('Google পরিচয় যাচাই হয়েছে — এখন 2FA Security PIN দিন');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      console.warn('Admin Google sign-in error:', code || err);
      if (code === 'auth/popup-blocked') {
        setErrorMsg('ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমোদন করে আবার চেষ্টা করুন।');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('এই ডোমেইনটি Firebase Authorized Domains-এ যুক্ত নেই।');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('নেটওয়ার্ক সমস্যার কারণে Google সাইন ইন করা যায়নি।');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google সাইন ইন পপ-আপটি বন্ধ করা হয়েছে।');
      } else {
        setErrorMsg('Google সাইন ইন সম্পন্ন করা যায়নি বা বাতিল হয়েছে।');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!/^\d{6}$/.test(pinInput)) {
      setErrorMsg('Security PIN অবশ্যই ঠিক ৬ ডিজিটের সংখ্যা হতে হবে।');
      return;
    }
    if (pinInput !== confirmPinInput) {
      setErrorMsg('দুইবার লেখা PIN মিলছে না।');
      return;
    }
    setBusy(true);
    try {
      const hash = await sha256Hex(pinInput);
      const codes = generateRecoveryCodes();
      const recoveryHashes = await Promise.all(codes.map((c) => sha256Hex(c)));
      const updated: AdminSecurityState = {
        ...loadAdminSecurityState(),
        pinHash: hash,
        recoveryHashes,
        failedAttempts: 0,
        lockoutUntil: undefined,
      };
      saveAdminSecurityState(updated);
      setSecState(updated);
      setNewlyGeneratedCodes(codes);
      setPinInput('');
      setConfirmPinInput('');
      onLogSecurityEvent('2FA PIN Configured', ADMIN_EMAIL, 'security');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const cur = loadAdminSecurityState();
      if (useRecoveryMode) {
        const cleaned = recoveryInput.trim().toUpperCase();
        const candidateHash = await sha256Hex(cleaned);
        const idx = (cur.recoveryHashes || []).indexOf(candidateHash);
        if (idx === -1) {
          recordFailure('invalid-recovery-code');
          setErrorMsg('রিকাভারি কোডটি সঠিক নয় বা ইতোমধ্যে ব্যবহৃত হয়েছে।');
          return;
        }
        const remaining = (cur.recoveryHashes || []).filter((_, i) => i !== idx);
        const updated: AdminSecurityState = {
          ...cur,
          recoveryHashes: remaining,
          failedAttempts: 0,
          lockoutUntil: undefined,
        };
        saveAdminSecurityState(updated);
        setSecState(updated);
        onLogSecurityEvent('Admin Unlocked via Recovery Code', ADMIN_EMAIL, 'warning');
        onNotify('রিকাভারি কোড দিয়ে অ্যাডমিন সেশন আনলক হয়েছে');
        onUnlocked();
        return;
      }

      const candidateHash = await sha256Hex(pinInput);
      if (candidateHash !== cur.pinHash) {
        recordFailure('wrong-2fa-pin');
        setPinInput('');
        setErrorMsg('2FA Security PIN সঠিক নয়।');
        return;
      }
      resetAttempts();
      setPinInput('');
      onLogSecurityEvent('Super Admin Login', ADMIN_EMAIL, 'info');
      onNotify('নিরাপদ Super Admin সেশন চালু হয়েছে');
      onUnlocked();
    } finally {
      setBusy(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${toBnNum(m)}:${String(s).padStart(2, '0').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])}`;
  };

  // CASE 1: Signed in as an unauthorized (non-Super-Admin) account
  if (user && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-5 py-20 animate-fade">
        <div
          className="rounded-xl border p-8 text-center space-y-5 shadow-sm"
          style={{ borderColor: '#B44332', backgroundColor: 'var(--surface)' }}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(180,67,50,0.12)', color: '#B44332' }}>
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold">প্রবেশাধিকার সংরক্ষিত</h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              আপনি বর্তমানে <span className="font-semibold" style={{ color: 'var(--text)' }}>{user.email}</span> দিয়ে লগইন আছেন। এই অ্যাডমিন ড্যাশবোর্ডটি শুধুমাত্র ওয়েবসাইটের একক মালিক (Super Admin)-এর জন্য সংরক্ষিত।
              {!emailVerified && ' (ইমেইল যাচাইকৃত নয়)'}
            </p>
            <p className="text-xs" style={{ color: '#B44332' }}>
              অননুমোদিত প্রবেশের চেষ্টা নিরাপত্তা লগে নথিভুক্ত হয়েছে।
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                await signOut(auth);
                onNotify('সাইন আউট সম্পন্ন হয়েছে');
              }}
              className="inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-white"
              style={{ backgroundColor: '#B44332' }}
            >
              <LogOut className="h-4 w-4" /> অ্যাকাউন্ট থেকে সাইন আউট
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <ArrowLeft className="h-4 w-4" /> মূলপাতায় ফিরুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // CASE 2: Verified Super Admin signed in -> 2FA PIN Setup or Verification Step
  if (user && isAdmin) {
    // 2a. Show freshly generated one-time recovery codes
    if (newlyGeneratedCodes) {
      return (
        <div className="mx-auto max-w-lg px-5 py-16 animate-fade">
          <div
            className="rounded-xl border p-7 space-y-5"
            style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 shrink-0" style={{ color: 'var(--primary)' }} />
              <div>
                <h1 className="font-editorial text-xl font-bold">2FA Security PIN সেট হয়েছে</h1>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  নিচের ৪টি একবার ব্যবহারযোগ্য রিকাভারি কোড নিরাপদ স্থানে সংরক্ষণ করুন।
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {newlyGeneratedCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-md border px-3 py-2 text-center font-mono text-sm font-bold tracking-wider"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
                >
                  {code}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(newlyGeneratedCodes.join('\n'));
                  onNotify(ok ? 'রিকাভারি কোড কপি হয়েছে' : 'কপি করা যায়নি');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--border)' }}
              >
                <Copy className="h-3.5 w-3.5" /> কপি করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    'opekkha-admin-recovery-codes.txt',
                    `Opekkha Super Admin Recovery Codes (${ADMIN_EMAIL})\n\n${newlyGeneratedCodes.join('\n')}\n`,
                    'text/plain'
                  );
                  onNotify('রিকাভারি কোড ডাউনলোড হয়েছে');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--border)' }}
              >
                <Download className="h-3.5 w-3.5" /> সংরক্ষণ করুন (.txt)
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewlyGeneratedCodes(null);
                onUnlocked();
              }}
              className="w-full rounded-md py-2.5 text-sm font-semibold"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              সংরক্ষণ করেছি — ড্যাশবোর্ডে প্রবেশ করুন
            </button>
          </div>
        </div>
      );
    }

    const needsSetup = !secState.pinHash;

    return (
      <div className="mx-auto max-w-md px-5 py-16 animate-fade">
        <div
          className="rounded-xl border p-7 space-y-5 shadow-sm"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--badge-bg)', color: 'var(--primary)' }}>
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="font-editorial text-2xl font-bold">
              {needsSetup ? '2FA Security PIN তৈরি করুন' : 'দ্বিতীয় ধাপের যাচাই (2FA)'}
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {needsSetup
                ? 'অ্যাডমিন ড্যাশবোর্ডে বাড়তি সুরক্ষার জন্য একটি ৬ ডিজিটের ব্যক্তিগত Security PIN নির্ধারণ করুন।'
                : 'সুপার অ্যাডমিন হিসেবে আপনার পরিচয় নিশ্চিত করতে ৬ ডিজিটের Security PIN অথবা রিকাভারি কোড দিন।'}
            </p>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--primary)' }}>
              <ShieldCheck className="h-3.5 w-3.5" /> {user.email} (Verified)
            </p>
          </div>

          {isLockedOut && (
            <div className="rounded-md border p-3 text-xs text-center space-y-1" style={{ borderColor: '#B44332', color: '#B44332' }}>
              <p className="font-semibold">নিরাপত্তা লক সক্রিয়</p>
              <p>পুনরায় চেষ্টা করুন: {formatCountdown(lockoutRemainingSec)}</p>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md border px-3 py-2 text-xs flex items-start gap-2" style={{ borderColor: '#B44332', color: '#B44332' }}>
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {needsSetup ? (
            <form onSubmit={handleSetupPin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">নতুন ৬ ডিজিটের PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full rounded-md border px-3 py-2.5 text-center font-mono text-lg tracking-[0.5em] outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">PIN নিশ্চিত করুন</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full rounded-md border px-3 py-2.5 text-center font-mono text-lg tracking-[0.5em] outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md py-2.5 text-sm font-semibold disabled:opacity-60"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                {busy ? 'সংরক্ষণ হচ্ছে...' : 'PIN সেট করুন ও রিকাভারি কোড নিন'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyPin} className="space-y-3.5">
              {useRecoveryMode ? (
                <div>
                  <label className="block text-xs font-medium mb-1">একবার ব্যবহারযোগ্য রিকাভারি কোড</label>
                  <input
                    type="text"
                    required
                    disabled={isLockedOut}
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX"
                    className="w-full rounded-md border px-3 py-2.5 text-center font-mono text-base tracking-widest outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium mb-1">৬ ডিজিটের Security PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    disabled={isLockedOut}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-md border px-3 py-2.5 text-center font-mono text-lg tracking-[0.5em] outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy || isLockedOut}
                className="w-full rounded-md py-2.5 text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                আনলক করুন
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecoveryMode((v) => !v);
                    setErrorMsg(null);
                  }}
                  className="hover:underline"
                  style={{ color: 'var(--primary)' }}
                >
                  {useRecoveryMode ? 'Security PIN দিয়ে চেষ্টা করুন' : 'রিকাভারি কোড ব্যবহার করুন'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    onNotify('সাইন আউট হয়েছে');
                  }}
                  className="hover:underline"
                  style={{ color: '#B44332' }}
                >
                  সাইন আউট
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // CASE 3: Guest Private Admin Login Gate
  return (
    <div className="mx-auto max-w-md px-5 py-16 animate-fade">
      <div
        className="rounded-xl border p-7 space-y-5 shadow-sm"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--badge-bg)', color: 'var(--primary)' }}>
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-editorial text-2xl font-bold">ব্যক্তিগত অ্যাডমিন প্রবেশদ্বার</h1>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            এই প্যানেলটি শুধুমাত্র ওয়েবসাইটের একক মালিক (Super Admin)-এর জন্য সংরক্ষিত। কোনো পাবলিক অ্যাডমিন রেজিস্ট্রেশন নেই।
          </p>
        </div>

        {isLockedOut && (
          <div className="rounded-md border p-3 text-xs text-center space-y-1" style={{ borderColor: '#B44332', color: '#B44332' }}>
            <p className="font-semibold">একাধিক ভুল চেষ্টার কারণে লগইন সাময়িক লক করা হয়েছে</p>
            <p className="tabular-nums">অবশিষ্ট সময়: {formatCountdown(lockoutRemainingSec)}</p>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-md border px-3 py-2 text-xs flex items-start gap-2" style={{ borderColor: '#B44332', color: '#B44332' }}>
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={busy || isLockedOut}
            onClick={handleGoogleLogin}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            <ShieldCheck className="h-4 w-4" />
            {busy ? 'যাচাই হচ্ছে...' : 'Google দিয়ে প্রবেশ করুন'}
          </button>
          <p className="text-[11px] text-center leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            অন্য কোনো Gmail, ইমেইল-পাসওয়ার্ড বা সাধারণ অ্যাকাউন্ট দিয়ে Admin Dashboard-এ প্রবেশ সম্পূর্ণ নিষিদ্ধ। Google যাচাইয়ের পর 2FA Security PIN ধাপ সম্পন্ন করতে হবে।
          </p>
        </div>

        <div className="border-t pt-4 flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
          <span>ভুল চেষ্টা: {toBnNum(secState.failedAttempts)} / {toBnNum(MAX_ATTEMPTS)}</span>
          <button type="button" onClick={onBackHome} className="hover:underline" style={{ color: 'var(--text)' }}>
            ← মূলপাতায় ফিরুন
          </button>
        </div>

        <p className="text-[10px] leading-relaxed text-center opacity-75" style={{ color: 'var(--text-muted)' }}>
          সকল ডেটাবেস রাইট Firestore Security Rules দ্বারা শুধুমাত্র যাচাইকৃত Google অ্যাকাউন্ট ({ADMIN_EMAIL})-এর জন্য সংরক্ষিত।
        </p>
      </div>
    </div>
  );
};
