import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, MailCheck, X } from 'lucide-react';
import { PageRoute, UserProfile } from '../types';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onEmailOtpSignedIn: (user: UserProfile) => void;
  onNavigate: (route: PageRoute) => void;
}

const OTP_LENGTH = 6;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const GoogleGLogo: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const SignInModal: React.FC<SignInModalProps> = React.memo(({
  open,
  onClose,
  onGoogleSignIn,
  onEmailOtpSignedIn,
  onNavigate,
}) => {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [resendTimer, setResendTimer] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Server email config probe & fallback state (shown only when no email API key is set or delivery fails)
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [demoAvailable, setDemoAvailable] = useState(false);
  const [canUseDemoFallback, setCanUseDemoFallback] = useState(false);
  const [demoMode, setDemoMode] = useState(true);
  const [demoHintCode, setDemoHintCode] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Check whether server has RESEND_API_KEY / SMTP configured
  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setCanUseDemoFallback(false);
    let active = true;
    void fetch('/api/auth/config', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!active || !cfg) return;
        setEmailConfigured(Boolean(cfg.emailConfigured));
        setDemoAvailable(Boolean(cfg.demoAvailable));
        if (cfg.emailConfigured) setDemoMode(false);
      })
      .catch(() => {
        // ignore if unreachable
      });
    return () => {
      active = false;
    };
  }, [open]);

  // Escape close & auto-focus
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => {
      if (step === 'email') emailInputRef.current?.focus();
      else otpRefs.current[0]?.focus();
    }, 80);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [open, step, onClose]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendTimer]);

  if (!open) return null;

  const resetAndClose = () => {
    setErrorMsg('');
    onClose();
  };

  const requestOtpCode = async (targetEmail: string, forceDemo = false) => {
    if (sending) return false;
    setErrorMsg('');
    setCanUseDemoFallback(false);
    setSending(true);
    try {
      const wantDemo = forceDemo || (!emailConfigured && demoAvailable && demoMode);
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
        },
        body: JSON.stringify({
          email: targetEmail,
          demoMode: wantDemo,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        demoMode?: boolean;
        demoCode?: string;
        canUseDemo?: boolean;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Could not send verification code.');
        setCanUseDemoFallback(Boolean(data.canUseDemo));
        return false;
      }

      if (data.demoMode && data.demoCode) {
        setDemoHintCode(data.demoCode);
      } else {
        setDemoHintCode(null);
      }
      setCanUseDemoFallback(false);
      setOtp(Array(OTP_LENGTH).fill(''));
      setResendTimer(30);
      setStep('otp');
      return true;
    } catch {
      setErrorMsg('Network error while sending code. Please try again.');
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleaned)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    await requestOtpCode(cleaned, false);
  };

  const handleOtpChange = (idx: number, rawVal: string) => {
    const digit = rawVal.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[idx] = digit;
    setOtp(next);
    if (errorMsg) setErrorMsg('');
    if (digit && idx < OTP_LENGTH - 1) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < OTP_LENGTH - 1) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((ch, i) => {
      next[i] = ch;
    });
    setOtp(next);
    if (errorMsg) setErrorMsg('');
    otpRefs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otp.join('');
    if (code.length < OTP_LENGTH) {
      setErrorMsg('Please enter all 6 digits.');
      return;
    }
    setErrorMsg('');
    setVerifying(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
        },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: {
          uid: string;
          email: string;
          displayName: string;
          role: 'reader';
        };
      };
      if (!res.ok || !data.ok || !data.user) {
        setErrorMsg(data.error || 'Incorrect or expired verification code.');
        return;
      }

      const signedInUser: UserProfile = {
        uid: data.user.uid,
        displayName: data.user.displayName,
        email: data.user.email,
        role: 'reader',
        emailNotifications: true,
        newsletterSubscribed: false,
      };
      setStep('email');
      setOtp(Array(OTP_LENGTH).fill(''));
      setDemoHintCode(null);
      setErrorMsg('');
      onEmailOtpSignedIn(signedInUser);
      onClose();
    } catch {
      setErrorMsg('Network error while verifying code. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleGoogleClick = async () => {
    if (googleLoading) return;
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const res = await onGoogleSignIn();
      if (res.ok) {
        setStep('email');
        setOtp(Array(OTP_LENGTH).fill(''));
        setDemoHintCode(null);
        setErrorMsg('');
        onClose();
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const goToPolicy = (view: 'terms' | 'privacy') => {
    onClose();
    onNavigate({ view });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25 backdrop-blur-[2px] animate-fade"
      onClick={resetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
    >
      <div
        className="relative w-full max-w-[380px] rounded-[16px] border border-[#f4a4a4] bg-white p-[24px] text-[#1f2937] shadow-[0_10px_25px_rgba(0,0,0,0.08)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-right Close Button */}
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close sign in dialog"
          className="absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div className="pr-6">
          <h2 id="signin-modal-title" className="text-[20px] font-bold leading-tight text-[#1f2937]">
            Sign in
          </h2>
          <p className="mt-1.5 text-[13px] leading-[1.4] text-[#6b7280]">
            We&apos;ll email you a 6-digit code. New here? The same code makes your account.
          </p>
        </div>

        {/* Step 1: Email Row / Step 2: 6-Digit OTP Verification */}
        <div className="mt-5">
          {step === 'email' ? (
            <form onSubmit={(e) => void handleSendCode(e)} className="space-y-2.5 animate-fade" noValidate>
              <div className="flex items-center gap-[8px]">
                <input
                  ref={emailInputRef}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Your email"
                  aria-label="Your email"
                  className="min-w-0 flex-1 rounded-full border border-[#d1d5db] bg-white px-4 py-2 text-[13.5px] text-[#1f2937] placeholder:text-gray-400 outline-none transition-colors focus:border-[#2e6b54] focus:ring-2 focus:ring-[#2e6b54]/15"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2e6b54] px-4 py-2 text-[13.5px] font-bold text-white transition-colors hover:bg-[#235341] active:scale-[0.98] disabled:opacity-70 shrink-0 whitespace-nowrap"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Sending
                    </>
                  ) : (
                    'Send code'
                  )}
                </button>
              </div>

              {/* Shown only when no email provider API key is configured yet */}
              {!emailConfigured && demoAvailable && (
                <label className="flex items-center gap-1.5 px-1 text-[11px] text-[#6b7280] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={demoMode}
                    onChange={(e) => setDemoMode(e.target.checked)}
                    className="rounded accent-[#2e6b54]"
                  />
                  <span>Demo Mode (show 6-digit code in browser before adding email API key)</span>
                </label>
              )}

              {errorMsg && (
                <div className="space-y-2 px-1" role="alert">
                  <p className="text-[12px] font-medium leading-[1.4] text-red-600">
                    {errorMsg}
                  </p>
                  {canUseDemoFallback && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void requestOtpCode(email.trim().toLowerCase(), true)}
                      className="inline-flex items-center justify-center rounded-full border border-[#cde0d3] bg-[#eef5f0] px-3 py-1 text-[11.5px] font-semibold text-[#2e6b54] transition-colors hover:bg-[#e1ede5] disabled:opacity-60"
                    >
                      Use 6-digit demo code instead
                    </button>
                  )}
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-3 animate-fade">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 text-[#6b7280] truncate">
                  <MailCheck className="h-3.5 w-3.5 text-[#2e6b54] shrink-0" />
                  <span className="truncate">
                    Enter the 6-digit code sent to <strong className="text-[#1f2937]">{email.trim()}</strong>
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between text-[11.5px]">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setErrorMsg('');
                    setDemoHintCode(null);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[#2e6b54] hover:underline"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Change email
                </button>
                {demoHintCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setOtp(demoHintCode.split(''));
                      setErrorMsg('');
                    }}
                    className="rounded-full bg-[#eef5f0] border border-[#cde0d3] px-2.5 py-0.5 text-[11px] font-semibold text-[#2e6b54] hover:bg-[#e1ede5]"
                    title="Click to auto-fill demo code"
                  >
                    Demo code: <span className="tabular-nums tracking-wider">{demoHintCode}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5">
                {otp.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    aria-label={`Verification digit ${idx + 1}`}
                    className="h-11 w-full rounded-[10px] border border-[#d1d5db] bg-white text-center text-[17px] font-bold text-[#1f2937] tabular-nums outline-none transition-all focus:border-[#2e6b54] focus:ring-2 focus:ring-[#2e6b54]/15"
                  />
                ))}
              </div>

              {errorMsg && (
                <p className="px-1 text-[12px] font-medium text-red-600" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={verifying}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2e6b54] px-4 py-2 text-[13.5px] font-bold text-white transition-colors hover:bg-[#235341] active:scale-[0.98] disabled:opacity-70"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    'Verify & Sign in'
                  )}
                </button>
                <button
                  type="button"
                  disabled={resendTimer > 0 || sending}
                  onClick={() => void requestOtpCode(email.trim().toLowerCase(), Boolean(demoHintCode))}
                  className="rounded-full border border-[#d1d5db] px-3 py-2 text-[11.5px] font-medium text-[#6b7280] transition-colors hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap"
                >
                  {resendTimer > 0 ? `Resend (${resendTimer}s)` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#e5e7eb]" />
          <span className="text-[12px] text-[#6b7280]">or</span>
          <div className="h-px flex-1 bg-[#e5e7eb]" />
        </div>

        {/* Google Sign-in Button */}
        <button
          type="button"
          onClick={() => void handleGoogleClick()}
          disabled={googleLoading}
          className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#d1d5db] bg-white px-4 py-2 text-[13.5px] font-medium text-[#1f2937] transition-colors hover:bg-gray-50 active:scale-[0.99] disabled:opacity-70"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-gray-500" />
          ) : (
            <GoogleGLogo />
          )}
          <span>{googleLoading ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        {/* Footer */}
        <p className="mt-4 text-center text-[11px] leading-[1.4] text-[#6b7280]">
          By signing in you agree to the{' '}
          <button
            type="button"
            onClick={() => goToPolicy('terms')}
            className="underline underline-offset-2 hover:text-[#2e6b54]"
          >
            Terms
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => goToPolicy('privacy')}
            className="underline underline-offset-2 hover:text-[#2e6b54]"
          >
            Privacy Policy
          </button>
          .
        </p>
      </div>
    </div>
  );
});
SignInModal.displayName = 'SignInModal';
