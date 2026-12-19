import React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Transaction, TxStatus } from '../../types/vtu';
import { ServiceType } from '../../types/vtu';
import { formatNaira, formatShortTime } from '../../utils/format';
import { ServiceAvatar } from './NetworkLogo';

interface TransactionRowProps {
  tx: Transaction;
  onSelect: (tx: Transaction) => void;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({ tx, onSelect }) => {
  const isCredit = tx.service === ServiceType.WALLET_FUND;

  const statusMeta =
    tx.status === TxStatus.SUCCESS
      ? {
          label: 'Success',
          color: 'text-emerald-600 dark:text-emerald-400',
          Icon: CheckCircle2,
        }
      : tx.status === TxStatus.PENDING
        ? {
            label: 'Pending',
            color: 'text-amber-600 dark:text-amber-400',
            Icon: Clock,
          }
        : {
            label: tx.autoRefunded ? 'Failed · Refunded' : 'Failed',
            color: 'text-red-600 dark:text-red-400',
            Icon: XCircle,
          };

  const StatusIcon = statusMeta.Icon;

  return (
    <button
      type="button"
      onClick={() => onSelect(tx)}
      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800 transition-colors min-h-[64px]"
    >
      <div className="flex items-center gap-3 min-w-0">
        <ServiceAvatar service={tx.service} network={tx.network} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {tx.title}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {tx.subtitle} · {formatShortTime(tx.createdAt)}
          </p>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p
          className={`text-sm font-bold tabular-nums ${
            isCredit && tx.status === TxStatus.SUCCESS
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-900 dark:text-white'
          }`}
        >
          {isCredit ? '+' : '−'}
          {formatNaira(tx.amount)}
        </p>
        <div className={`inline-flex items-center justify-end gap-1 text-[11px] font-semibold mt-0.5 ${statusMeta.color}`}>
          <StatusIcon className="w-3 h-3 shrink-0" />
          <span>{statusMeta.label}</span>
        </div>
      </div>
    </button>
  );
};
