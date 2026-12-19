import React from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { formatNaira, formatShortTime } from '../../utils/format';
import { Transaction } from '../../types/vtu';

export interface ConfirmDetailRow {
  label: string;
  value: string;
  highlight?: boolean;
}

interface ConfirmSheetProps {
  open: boolean;
  title: string;
  amount: number;
  rows: ConfirmDetailRow[];
  walletBalance: number;
  duplicateTx?: Transaction | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmSheet: React.FC<ConfirmSheetProps> = ({
  open,
  title,
  amount,
  rows,
  walletBalance,
  duplicateTx,
  onClose,
  onConfirm,
}) => {
  if (!open) return null;

  const insufficient = amount > walletBalance;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sheet-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 id="confirm-sheet-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close confirmation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="text-center py-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Amount to pay</p>
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
              {formatNaira(amount)}
            </p>
          </div>

          {duplicateTx && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 p-3.5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Possible duplicate purchase</p>
                <p className="leading-relaxed">
                  You already placed {formatNaira(duplicateTx.amount)} for {duplicateTx.recipient}{' '}
                  ({formatShortTime(duplicateTx.createdAt)}). Confirm only if you want to buy again.
                </p>
              </div>
            </div>
          )}

          {insufficient && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 p-3.5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900 dark:text-red-200">
                <p className="font-bold">Insufficient wallet balance</p>
                <p className="mt-0.5">
                  Your balance is {formatNaira(walletBalance)}. Fund your wallet to complete this purchase.
                </p>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 px-4">
            {rows.map((row) => (
              <div key={row.label} className="flex items-center justify-between py-3 gap-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">{row.label}</span>
                <span
                  className={`text-right font-semibold truncate ${
                    row.highlight
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between py-3 gap-4 text-sm">
              <span className="text-slate-500 dark:text-slate-400">Wallet balance</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatNaira(walletBalance)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Babadata never asks for your PIN or password outside this checkout.</span>
          </div>
        </div>

        <div className="p-5 pt-2 flex gap-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={insufficient}
            onClick={onConfirm}
            className="flex-[1.5] min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold shadow-sm active:scale-[0.98] transition-all"
          >
            {duplicateTx ? 'Buy anyway' : 'Continue to PIN'}
          </button>
        </div>
      </div>
    </div>
  );
};
