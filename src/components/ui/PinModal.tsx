import React, { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock, ShieldCheck, X } from 'lucide-react';
import { formatNaira, verifyPin } from '../../utils/format';

interface PinModalProps {
  open: boolean;
  amount: number;
  actionLabel: string;
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  loading?: boolean;
  onClose: () => void;
  onAuthorized: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  open,
  amount,
  actionLabel,
  pinHash,
  pinSalt,
  biometricEnabled,
  loading = false,
  onClose,
  onAuthorized,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [biometricScanning, setBiometricScanning] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setError('');
      setBiometricScanning(false);
    }
  }, [open]);

  const submitPin = (candidate: string) => {
    if (verifyPin(candidate, pinSalt, pinHash)) {
      setError('');
      onAuthorized();
    } else {
      setError('Incorrect 4-digit PIN. Try again.');
      setPin('');
    }
  };

  const handleDigit = (digit: string) => {
    if (loading || biometricScanning) return;
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === 4) {
      setTimeout(() => submitPin(next), 120);
    }
  };

  const handleBackspace = () => {
    if (loading || biometricScanning) return;
    setPin((p) => p.slice(0, -1));
    setError('');
  };

  const handleBiometric = () => {
    if (loading || biometricScanning) return;
    setBiometricScanning(true);
    setError('');
    setTimeout(() => {
      setBiometricScanning(false);
      onAuthorized();
    }, 650);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 id="pin-modal-title" className="text-base font-bold">
              Enter Transaction PIN
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Cancel PIN entry"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-center mt-3 mb-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">{actionLabel}</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {formatNaira(amount)}
          </p>
        </div>

        {/* PIN Dots */}
        <div className="flex items-center justify-center gap-4 mb-3">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-all ${
                  error
                    ? 'border-red-400 bg-red-50 dark:bg-red-950/40'
                    : filled
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <div
                  className={`w-3 h-3 rounded-full transition-transform ${
                    filled ? 'bg-blue-600 dark:bg-blue-400 scale-100' : 'bg-transparent scale-50'
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div className="min-h-[20px] text-center mb-3">
          {error ? (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          ) : loading ? (
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Processing payment securely...
            </p>
          ) : biometricScanning ? (
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Verifying fingerprint...
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Demo PIN: 1234
            </p>
          )}
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={loading || biometricScanning}
              onClick={() => handleDigit(digit)}
              className="h-13 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-lg font-bold text-slate-900 dark:text-white active:scale-95 transition-all tabular-nums"
            >
              {digit}
            </button>
          ))}

          {biometricEnabled ? (
            <button
              type="button"
              disabled={loading || biometricScanning}
              onClick={handleBiometric}
              className="h-13 rounded-2xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center active:scale-95 transition-all"
              aria-label="Authorize with fingerprint"
            >
              <Fingerprint className="w-6 h-6" />
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            disabled={loading || biometricScanning}
            onClick={() => handleDigit('0')}
            className="h-13 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-lg font-bold text-slate-900 dark:text-white active:scale-95 transition-all tabular-nums"
          >
            0
          </button>

          <button
            type="button"
            disabled={loading || biometricScanning}
            onClick={handleBackspace}
            className="h-13 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-all"
            aria-label="Delete digit"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Babadata never asks for your PIN or password.</span>
        </div>
      </div>
    </div>
  );
};
