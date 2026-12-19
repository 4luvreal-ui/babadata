import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, Gift, Share2, Users } from 'lucide-react';
import { ReferralRecord, UserAccount } from '../../types/vtu';
import { formatNaira, formatShortTime } from '../../utils/format';

interface ReferralScreenProps {
  user: UserAccount;
  referrals: ReferralRecord[];
  onBack: () => void;
  onClaimBonus: () => void;
}

export const ReferralScreen: React.FC<ReferralScreenProps> = ({
  user,
  referrals,
  onBack,
  onClaimBonus,
}) => {
  const [copied, setCopied] = useState(false);
  const [claimedMsg, setClaimedMsg] = useState('');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(user.referralCode);
    } catch {
      // Ignore
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    const shareText = `Join me on Babadata for cheap Nigerian data and instant bills! Use my referral code ${user.referralCode} when signing up.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Babadata Referral', text: shareText });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleClaim = () => {
    if (user.referralBonus < 500) return;
    const amt = user.referralBonus;
    onClaimBonus();
    setClaimedMsg(`${formatNaira(amt)} transferred to your Babadata wallet!`);
    setTimeout(() => setClaimedMsg(''), 3000);
  };

  const activeCount = referrals.filter((r) => r.status === 'Active').length;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Refer &amp; Earn
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Earn ₦500 when a friend funds their wallet
          </p>
        </div>
      </div>

      {/* Hero Referral Card */}
      <div className="rounded-3xl bg-[#0B1F4B] text-white p-6 space-y-5 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-200">Available Referral Bonus</p>
            <p className="text-3xl font-extrabold tabular-nums">
              {formatNaira(user.referralBonus, true)}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-600/30 flex items-center justify-center shrink-0">
            <Gift className="w-6 h-6 text-blue-300" />
          </div>
        </div>

        <div className="rounded-2xl bg-white/10 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-blue-200">Your Referral Code</p>
            <p className="text-lg font-extrabold font-mono-tabular tracking-wider mt-0.5">
              {user.referralCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={user.referralBonus < 500}
          onClick={handleClaim}
          className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B1F4B] hover:bg-blue-50 disabled:opacity-50 font-bold text-sm transition-colors"
        >
          {user.referralBonus >= 500
            ? `Claim ${formatNaira(user.referralBonus)} to Wallet`
            : 'Minimum claimable bonus is ₦500'}
        </button>

        {claimedMsg && (
          <p className="text-xs font-semibold text-emerald-300 text-center">{claimedMsg}</p>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Invited Friends</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {referrals.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active &amp; Credited</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
      </div>

      {/* Referral List */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Bonus Tracker</h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {referrals.map((ref) => (
            <div key={ref.id} className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{ref.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Joined {formatShortTime(ref.joinedAt)} · {ref.status}
                  </p>
                </div>
              </div>
              <span
                className={`text-sm font-bold tabular-nums ${
                  ref.status === 'Active'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                +{formatNaira(ref.reward)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
