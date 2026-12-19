import React, { useState } from 'react';
import {
  ArrowRight,
  Loader2,
  ShieldCheck,
  Smartphone,
  Wallet,
  Zap,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../../firebase';

interface OnboardingAuthProps {
  authLoading?: boolean;
}

const SLIDES = [
  {
    title: 'Instant Airtime & Cheap Data',
    body: 'Top up MTN, Airtel, Glo, and 9mobile in under 5 seconds with zero hidden charges.',
    icon: Smartphone,
    accent: 'bg-blue-600',
  },
  {
    title: 'Cable TV & Power Tokens',
    body: 'Verify your DStv, GOtv, StarTimes smartcard or prepaid meter before you pay, and get instant tokens.',
    icon: Zap,
    accent: 'bg-[#0B1F4B]',
  },
  {
    title: 'Cloud Wallet & Auto-Refunds',
    body: 'Your wallet balance, receipts, and beneficiaries stay synced across devices with automatic refunds on failed orders.',
    icon: Wallet,
    accent: 'bg-emerald-600',
  },
];

export const OnboardingAuth: React.FC<OnboardingAuthProps> = ({ authLoading = false }) => {
  const [step, setStep] = useState<'slides' | 'auth'>('slides');
  const [slideIdx, setSlideIdx] = useState(0);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');

  const handleNextSlide = () => {
    if (slideIdx < SLIDES.length - 1) {
      setSlideIdx((i) => i + 1);
    } else {
      setStep('auth');
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setError(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed. Please try again.'
          : msg
      );
    } finally {
      setSigningIn(false);
    }
  };

  const slide = SLIDES[slideIdx];
  const SlideIcon = slide.icon;

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#070D19] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left brand panel */}
        <div
          className={`${
            step === 'slides' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between rounded-3xl bg-[#0B1F4B] text-white p-7 sm:p-9 shadow-xl relative overflow-hidden`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xl font-extrabold tracking-tight">Babadata</span>
            {step === 'slides' && (
              <button
                type="button"
                onClick={() => setStep('auth')}
                className="text-sm font-medium text-blue-200 hover:text-white min-h-[44px] px-2"
              >
                Skip
              </button>
            )}
          </div>

          <div className="my-10 space-y-6">
            <div className={`w-16 h-16 rounded-2xl ${slide.accent} flex items-center justify-center shadow-lg`}>
              <SlideIcon className="w-8 h-8 text-white" />
            </div>

            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance">
                {slide.title}
              </h1>
              <p className="text-sm sm:text-base text-blue-100/85 leading-relaxed">
                {slide.body}
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div className="flex items-center gap-2">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIdx ? 'w-8 bg-blue-400' : 'w-2 bg-white/25 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            {step === 'slides' && (
              <button
                type="button"
                onClick={handleNextSlide}
                className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <span>{slideIdx === SLIDES.length - 1 ? 'Get Started' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Firebase Google Auth card */}
        <div
          className={`${
            step === 'auth' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm`}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Sign in to Babadata
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Access your cloud wallet, receipts, and saved beneficiaries.
                </p>
              </div>
              {step === 'auth' && (
                <button
                  type="button"
                  onClick={() => setStep('slides')}
                  className="lg:hidden text-xs font-semibold text-blue-600 dark:text-blue-400 min-h-[44px] px-2"
                >
                  Tour
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-slate-900 dark:text-white">
                What happens after sign-in:
              </p>
              <p>• Your dedicated virtual bank account is created automatically.</p>
              <p>• Default 4-digit purchase PIN starts as <strong className="font-mono-tabular">1234</strong> (change it anytime in Profile).</p>
              <p>• Every transaction is persisted securely to Cloud Firestore.</p>
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={signingIn || authLoading}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-3 active:scale-[0.98] transition-all"
            >
              {signingIn || authLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
              )}
              <span>
                {signingIn || authLoading ? 'Connecting account...' : 'Continue with Google'}
              </span>
            </button>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Babadata never asks for your PIN or password.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
