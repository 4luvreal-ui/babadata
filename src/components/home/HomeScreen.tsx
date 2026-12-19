import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Plus,
  Smartphone,
  Tv,
  Wifi,
  Zap,
} from 'lucide-react';
import { ActiveRoute, Transaction, UserAccount } from '../../types/vtu';
import { getGreeting } from '../../utils/format';
import { AnimatedBalance } from './../ui/AnimatedBalance';
import { TransactionRow } from './../ui/TransactionRow';
import { TransactionSkeletonList } from './../ui/Skeletons';

interface HomeScreenProps {
  user: UserAccount;
  balance: number;
  balanceHidden: boolean;
  onToggleBalanceHidden: () => void;
  transactions: Transaction[];
  loadingRecent?: boolean;
  onNavigate: (route: ActiveRoute) => void;
  onSelectTransaction: (tx: Transaction) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  balance,
  balanceHidden,
  onToggleBalanceHidden,
  transactions,
  loadingRecent = false,
  onNavigate,
  onSelectTransaction,
}) => {
  const [copiedAcct, setCopiedAcct] = useState(false);

  const firstName = user.fullName.split(' ')[0] || 'Friend';
  const verifiedPrimaryAccount = user.virtualAccounts?.find(
    (a) => a.verified && a.source !== 'sandbox'
  );

  const handleCopyAccount = async () => {
    if (!verifiedPrimaryAccount) return;
    try {
      await navigator.clipboard.writeText(verifiedPrimaryAccount.accountNumber);
    } catch {
      // Fallback ignored
    }
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 1800);
  };

  const quickActions = [
    {
      label: 'Airtime',
      icon: Smartphone,
      tone: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
      route: { view: 'airtime' } as ActiveRoute,
    },
    {
      label: 'Data',
      icon: Wifi,
      tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
      route: { view: 'data' } as ActiveRoute,
    },
    {
      label: 'Cable TV',
      icon: Tv,
      tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
      route: { view: 'cable' } as ActiveRoute,
    },
    {
      label: 'Electricity',
      icon: Zap,
      tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
      route: { view: 'electricity' } as ActiveRoute,
    },
    {
      label: 'Education',
      icon: GraduationCap,
      tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
      route: { view: 'education' } as ActiveRoute,
    },
  ];

  const recent = transactions.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Greeting header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {getGreeting()}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {firstName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'referral' })}
          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline min-h-[44px] px-2 flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <span>Earn ₦500/invite</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Desktop 2-column top layout: Wallet Card + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Wallet Hero Card */}
        <section
          aria-label="Wallet Balance"
          className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-[#0B1F4B] via-[#133273] to-[#2563EB] text-white p-6 flex flex-col justify-between shadow-lg shadow-blue-900/15"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-blue-100/85">Babadata Wallet</span>
              <button
                type="button"
                onClick={onToggleBalanceHidden}
                aria-label={balanceHidden ? 'Show wallet balance' : 'Hide wallet balance'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
              >
                {balanceHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {verifiedPrimaryAccount ? (
              <button
                type="button"
                onClick={handleCopyAccount}
                className="flex items-center gap-1.5 text-xs font-medium text-blue-100 hover:text-white bg-white/10 hover:bg-white/15 rounded-xl px-2.5 py-1.5 transition-colors whitespace-nowrap"
              >
                <span className="font-mono-tabular">
                  {verifiedPrimaryAccount.bankName} · {verifiedPrimaryAccount.accountNumber}
                </span>
                {copiedAcct ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'fund-wallet' })}
                className="flex items-center gap-1 text-xs font-medium text-blue-100 hover:text-white bg-white/10 hover:bg-white/15 rounded-xl px-2.5 py-1.5 transition-colors whitespace-nowrap"
              >
                <span>Bank Top-Up</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="my-6">
            <AnimatedBalance
              value={balance}
              hidden={balanceHidden}
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'fund-wallet' })}
              className="flex-1 min-h-[46px] rounded-2xl bg-white text-[#0B1F4B] hover:bg-blue-50 font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Fund wallet</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'tab', tab: 'history' })}
              className="min-h-[46px] px-4 rounded-2xl bg-white/15 hover:bg-white/20 text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              History
            </button>
          </div>
        </section>

        {/* Quick Actions + Promo */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Quick Services</h2>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'tab', tab: 'services' })}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                View all
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {quickActions.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className="min-h-[84px] rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 p-3 flex flex-col items-center justify-center gap-2 active:scale-[0.97] transition-all"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.tone}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Single focused Promo Banner */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'data' })}
            className="w-full text-left rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900 px-5 py-4 flex items-center justify-between gap-4 hover:bg-blue-100/70 dark:hover:bg-blue-950/70 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                MTN SME 1GB at ₦284
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                30 days validity · Zero service fee · Instant delivery
              </p>
            </div>
            <span className="shrink-0 text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 whitespace-nowrap">
              Buy Data
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </div>

      {/* Recent Transactions */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Transactions</h2>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'tab', tab: 'history' })}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline min-h-[36px] px-1 whitespace-nowrap"
          >
            See all
          </button>
        </div>

        {loadingRecent ? (
          <TransactionSkeletonList count={4} />
        ) : recent.length === 0 ? (
          <div className="py-10 px-5 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No transactions yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your airtime, data, cable TV, and electricity receipts will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recent.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onSelect={onSelectTransaction} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
