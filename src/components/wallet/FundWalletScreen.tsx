import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  Transaction,
  TxStatus,
  UserAccount,
  VirtualBankAccount,
  VirtualDepositEvent,
} from '../../types/vtu';
import {
  checkTransactionStatus,
  fetchSettledVirtualDeposits,
  fetchUserVirtualAccounts,
  initiateInstantBankTransfer,
  initiateWalletFunding,
} from '../../services/vtuApi';
import { formatNaira } from '../../utils/format';

interface FundWalletScreenProps {
  user: UserAccount;
  walletBalance: number;
  isOffline: boolean;
  onBack: () => void;
  onFundingInitiated: (tx: Transaction) => Promise<void> | void;
  onTransactionUpdated: (tx: Transaction, balanceDelta: number) => Promise<void> | void;
  onDepositsSettled?: (deposits: VirtualDepositEvent[]) => Promise<Transaction[]>;
  onVirtualAccountsLoaded?: (accounts: VirtualBankAccount[], phoneUsed?: string) => void;
  onOpenReceipt: (tx: Transaction) => void;
}

const FUND_PRESETS = [2000, 5000, 10000, 25000];

const BANK_ACCENT_STYLES: Record<string, string> = {
  'wema-bank': 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
  'moniepoint-mfb': 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  'moniepoint-microfinance-bank': 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  'sterling-bank': 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  'titan-paystack': 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
};

export const FundWalletScreen: React.FC<FundWalletScreenProps> = ({
  user,
  walletBalance,
  isOffline,
  onBack,
  onFundingInitiated,
  onTransactionUpdated,
  onDepositsSettled,
  onVirtualAccountsLoaded,
  onOpenReceipt,
}) => {
  const [method, setMethod] = useState<'transfer' | 'card'>('transfer');
  const [amountInput, setAmountInput] = useState('5000');
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);

  const initialLiveAccounts = useMemo<VirtualBankAccount[]>(
    () => (user.virtualAccounts || []).filter((a) => a.verified && a.source !== 'sandbox'),
    [user.virtualAccounts]
  );

  const [virtualAccounts, setVirtualAccounts] = useState<VirtualBankAccount[]>(initialLiveAccounts);
  const [loadingAccounts, setLoadingAccounts] = useState<boolean>(initialLiveAccounts.length === 0);
  const [requiresKyc, setRequiresKyc] = useState(false);
  const [providerMessage, setProviderMessage] = useState('');
  const [monnifyConfigured, setMonnifyConfigured] = useState(false);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(initialLiveAccounts[0]?.id || '');

  // Transient KYC fields for CBN/Monnify/Paystack verification — never persisted locally
  const [kycType, setKycType] = useState<'nin' | 'bvn'>('nin');
  const [kycNumber, setKycNumber] = useState('');
  const [kycPhone, setKycPhone] = useState(user.phone || '');
  const [activatingKyc, setActivatingKyc] = useState(false);

  // Instant Paystack one-time NIBSS transfer or hosted checkout state
  const [oneTimeAccount, setOneTimeAccount] = useState<{
    bankName: string;
    accountNumber: string;
    accountName: string;
    expiresAt?: string;
  } | null>(null);
  const [copiedOneTime, setCopiedOneTime] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [activeFundingTx, setActiveFundingTx] = useState<Transaction | null>(null);
  const [error, setError] = useState('');

  const walletBalanceRef = useRef(walletBalance);
  walletBalanceRef.current = walletBalance;

  useEffect(() => {
    setVirtualAccounts(initialLiveAccounts);
    setSelectedAccountId((curr) =>
      initialLiveAccounts.some((a) => a.id === curr) ? curr : initialLiveAccounts[0]?.id || ''
    );
  }, [initialLiveAccounts]);

  // Fetch live NIBSS Virtual Accounts & Gateway capabilities from backend
  useEffect(() => {
    if (isOffline) {
      setLoadingAccounts(false);
      return;
    }
    let cancelled = false;
    setLoadingAccounts(true);
    fetchUserVirtualAccounts({
      fullName: user.fullName,
      phone: user.phone,
    })
      .then((resp) => {
        if (cancelled) return;
        setMonnifyConfigured(Boolean(resp.monnifyConfigured));
        setPaystackConfigured(Boolean(resp.paystackConfigured));
        setRequiresKyc(Boolean(resp.requiresKyc));
        setProviderMessage(resp.providerMessage || '');

        if (resp.liveReady && resp.accounts.length > 0) {
          setVirtualAccounts(resp.accounts);
          setSelectedAccountId(resp.accounts[0].id);
          onVirtualAccountsLoaded?.(resp.accounts);
        } else {
          setVirtualAccounts([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProviderMessage('Unable to reach payment gateway right now. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAccounts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOffline, onVirtualAccountsLoaded, user.fullName, user.phone]);

  const selectedAccount = useMemo(
    () => virtualAccounts.find((a) => a.id === selectedAccountId) || virtualAccounts[0],
    [selectedAccountId, virtualAccounts]
  );

  const amount = Math.floor(Number(amountInput) || 0);

  const handleCopyAccount = async (acct: VirtualBankAccount) => {
    try {
      await navigator.clipboard.writeText(acct.accountNumber);
    } catch {
      // Ignore clipboard fallback
    }
    setCopiedAccountId(acct.id);
    setSelectedAccountId(acct.id);
    setTimeout(() => {
      setCopiedAccountId((curr) => (curr === acct.id ? null : curr));
    }, 1800);
  };

  const handleCopyOneTimeAccount = async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
    } catch {
      // Ignore clipboard fallback
    }
    setCopiedOneTime(true);
    setTimeout(() => setCopiedOneTime(false), 1800);
  };

  const handleCheckStatus = useCallback(
    async (txToCheck?: Transaction) => {
      const target = txToCheck || activeFundingTx;
      if (!target || target.status !== TxStatus.PENDING) return;
      setCheckingStatus(true);
      setError('');
      try {
        const { updatedTx, balanceDelta } = await checkTransactionStatus(
          target,
          walletBalanceRef.current,
          isOffline
        );
        setActiveFundingTx(updatedTx);
        if (updatedTx.status !== target.status || balanceDelta !== 0) {
          await onTransactionUpdated(updatedTx, balanceDelta);
          if (updatedTx.status === TxStatus.SUCCESS) {
            setOneTimeAccount(null);
            setCheckoutUrl(null);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not check settlement status.');
      } finally {
        setCheckingStatus(false);
      }
    },
    [activeFundingTx, isOffline, onTransactionUpdated]
  );

  // Automatic deposit polling while on Bank Transfer tab (credits within seconds of incoming transfer)
  useEffect(() => {
    if (isOffline || method !== 'transfer' || !onDepositsSettled) return;
    let cancelled = false;

    const pollDeposits = async () => {
      try {
        const deposits = await fetchSettledVirtualDeposits();
        if (!cancelled && deposits.length > 0) {
          const creditedTxs = await onDepositsSettled(deposits);
          if (!cancelled && creditedTxs.length > 0) {
            setActiveFundingTx(creditedTxs[0]);
            setOneTimeAccount(null);
            setCheckoutUrl(null);
          }
        }
      } catch {
        // Silent background poll retry
      }
    };

    void pollDeposits();
    const intervalId = setInterval(() => {
      void pollDeposits();
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [isOffline, method, onDepositsSettled]);

  // Poll pending Paystack/Virtual funding transaction every 4 seconds until settled
  useEffect(() => {
    if (!activeFundingTx || activeFundingTx.status !== TxStatus.PENDING || isOffline) return;
    const intervalId = setInterval(() => {
      void handleCheckStatus(activeFundingTx);
    }, 4000);
    return () => clearInterval(intervalId);
  }, [activeFundingTx, handleCheckStatus, isOffline]);

  const handleActivateKycAccounts = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = kycNumber.replace(/\D/g, '');
    const phoneDigits = kycPhone.replace(/\D/g, '');
    if (monnifyConfigured && digits.length !== 11) {
      setError(`Enter a valid 11-digit ${kycType.toUpperCase()} to generate your verified bank accounts.`);
      return;
    }
    if (!user.phone && phoneDigits.length < 10) {
      setError('Enter a valid Nigerian phone number (e.g. 08031234567).');
      return;
    }

    setActivatingKyc(true);
    try {
      const resp = await fetchUserVirtualAccounts({
        fullName: user.fullName,
        phone: kycPhone.trim() || user.phone,
        bvn: kycType === 'bvn' ? digits : undefined,
        nin: kycType === 'nin' ? digits : undefined,
      });
      // Immediately clear sensitive KYC number from React state
      setKycNumber('');
      setRequiresKyc(Boolean(resp.requiresKyc));
      setProviderMessage(resp.providerMessage || '');

      if (resp.liveReady && resp.accounts.length > 0) {
        setVirtualAccounts(resp.accounts);
        setSelectedAccountId(resp.accounts[0].id);
        onVirtualAccountsLoaded?.(resp.accounts, kycPhone.trim() || undefined);
      } else if (resp.providerMessage) {
        setError(resp.providerMessage);
      }
    } catch (err) {
      setKycNumber('');
      setError(err instanceof Error ? err.message : 'Unable to activate dedicated accounts.');
    } finally {
      setActivatingKyc(false);
    }
  };

  const handleInitiateTransfer = async () => {
    setError('');
    if (amount < 100 || amount > 1000000) {
      setError('Funding amount must be between ₦100 and ₦1,000,000.');
      return;
    }
    const targetAcct = selectedAccount;
    if (!targetAcct) {
      setError('No verified virtual account selected.');
      return;
    }
    setSubmitting(true);
    try {
      const { tx } = await initiateWalletFunding({
        method: 'Bank Transfer',
        amount,
        accountNumber: targetAcct.accountNumber,
        bankName: targetAcct.bankName,
        currentBalance: walletBalance,
        isOffline,
      });
      await onFundingInitiated(tx);
      setActiveFundingTx(tx);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate funding check.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateInstantTransfer = async () => {
    setError('');
    if (amount < 100 || amount > 1000000) {
      setError('Funding amount must be between ₦100 and ₦1,000,000.');
      return;
    }
    setSubmitting(true);
    setOneTimeAccount(null);
    setCheckoutUrl(null);
    try {
      const result = await initiateInstantBankTransfer({
        amount,
        currentBalance: walletBalance,
        isOffline,
      });
      await onFundingInitiated(result.tx);
      setActiveFundingTx(result.tx);
      if (result.oneTimeAccount) {
        setOneTimeAccount(result.oneTimeAccount);
      }
      if (result.authorizationUrl) {
        setCheckoutUrl(result.authorizationUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create bank transfer checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCardCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (amount < 100 || amount > 500000) {
      setError('Card top-up must be between ₦100 and ₦500,000.');
      return;
    }
    if (!paystackConfigured) {
      setError(
        user.isAdmin
          ? 'Card Checkout requires PAYSTACK_SECRET_KEY in Settings → Secrets.'
          : 'Card payment is not enabled yet. Please use Bank Transfer.'
      );
      return;
    }

    setSubmitting(true);
    setCheckoutUrl(null);
    try {
      const { tx, authorizationUrl } = await initiateWalletFunding({
        method: 'Card Checkout',
        amount,
        accountNumber: selectedAccount?.accountNumber || 'Paystack Checkout',
        bankName: 'Card Checkout',
        currentBalance: walletBalance,
        isOffline,
      });
      await onFundingInitiated(tx);
      setActiveFundingTx(tx);
      if (authorizationUrl) {
        setCheckoutUrl(authorizationUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Paystack card checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Fund Wallet</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Current balance: {formatNaira(walletBalance, true)}
          </p>
        </div>
      </div>

      {/* Pending / Confirmed Banner */}
      {activeFundingTx && (
        <div
          className={`rounded-3xl border p-5 space-y-3.5 ${
            activeFundingTx.status === TxStatus.SUCCESS
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
              : activeFundingTx.status === TxStatus.FAILED
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
          }`}
        >
          <div className="flex items-start gap-3">
            {activeFundingTx.status === TxStatus.SUCCESS ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : activeFundingTx.status === TxStatus.FAILED ? (
              <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 flex-1">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {activeFundingTx.status === TxStatus.SUCCESS
                  ? `${formatNaira(activeFundingTx.amount)} Credited to Wallet`
                  : activeFundingTx.status === TxStatus.FAILED
                    ? `Payment Not Completed · ${formatNaira(activeFundingTx.amount)}`
                    : `Awaiting Transfer · ${formatNaira(activeFundingTx.amount)}`}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeFundingTx.status === TxStatus.SUCCESS
                  ? `Reference ${activeFundingTx.reference} is settled and your full transfer amount is ready to spend.`
                  : activeFundingTx.status === TxStatus.FAILED
                    ? 'This payment was cancelled or failed verification.'
                    : 'Checking incoming bank settlement automatically — your wallet updates within seconds once confirmed.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {checkoutUrl && activeFundingTx.status === TxStatus.PENDING && (
              <a
                href={checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Open Paystack Checkout</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {activeFundingTx.status === TxStatus.PENDING && (
              <button
                type="button"
                disabled={checkingStatus}
                onClick={() => void handleCheckStatus()}
                className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                {checkingStatus ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>{checkingStatus ? 'Verifying...' : 'Check status'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenReceipt(activeFundingTx)}
              className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              View Receipt
            </button>
          </div>
        </div>
      )}

      {/* Method Switch */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => {
            setMethod('transfer');
            setError('');
          }}
          className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            method === 'transfer'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Bank Transfer</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMethod('card');
            setError('');
          }}
          className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            method === 'card'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Card Payment</span>
        </button>
      </div>

      {method === 'transfer' ? (
        <div className="space-y-5">
          {/* Verified Live Virtual Accounts */}
          {virtualAccounts.length > 0 ? (
            <>
              <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <BadgeCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        Verified Virtual Accounts
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Bank transfers to any of these dedicated accounts automatically credit your full transfer amount within seconds.
                    </p>
                  </div>
                  {loadingAccounts && <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0 mt-1" />}
                </div>

                <div className="space-y-3">
                  {virtualAccounts.map((acct) => {
                    const isSelected = selectedAccount?.id === acct.id;
                    const isCopied = copiedAccountId === acct.id;
                    const badgeStyle =
                      BANK_ACCENT_STYLES[acct.bankSlug] ||
                      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

                    return (
                      <div
                        key={acct.id}
                        onClick={() => setSelectedAccountId(acct.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedAccountId(acct.id);
                          }
                        }}
                        className={`rounded-2xl border p-4 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/25 ring-1 ring-blue-600/20'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${badgeStyle}`}>
                                {acct.bankName}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verified NIBSS</span>
                              </span>
                            </div>
                            <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white tracking-wide pt-0.5">
                              {acct.accountNumber}
                            </p>
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                              {acct.accountName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Zap className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>{acct.feeLabel || '₦0 fee · Full amount credited within seconds'}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyAccount(acct);
                            }}
                            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                              isCopied
                                ? 'bg-emerald-600 text-white'
                                : 'bg-blue-600 hover:bg-blue-700 text-white'
                            }`}
                          >
                            {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            <span>{isCopied ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Already transferred? Confirm Amount ({selectedAccount?.bankName || 'Bank Transfer'})
                  </label>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {FUND_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAmountInput(String(p))}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold tabular-nums transition-all ${
                          amount === p
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatNaira(p)}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                      ₦
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={100}
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full h-12 pl-9 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-base font-bold font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleInitiateTransfer()}
                  className="w-full min-h-[50px] rounded-2xl bg-[#0B1F4B] dark:bg-blue-600 hover:opacity-95 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>
                    I&apos;ve Sent {formatNaira(amount)} to {selectedAccount?.bankName || 'Virtual Account'}
                  </span>
                </button>
              </section>
            </>
          ) : loadingAccounts ? (
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600 shrink-0" />
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Checking verified NIBSS virtual accounts for your profile...
              </div>
            </section>
          ) : (
            <div className="space-y-5">
              {/* KYC Activation Form when Monnify or Paystack requires NIN/BVN/Phone */}
              {requiresKyc && (monnifyConfigured || paystackConfigured) && (
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        Activate Dedicated Bank Accounts
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {providerMessage ||
                        'CBN regulations require one-time NIN or BVN verification before issuing permanent Moniepoint, Wema, or Sterling virtual accounts.'}
                    </p>
                  </div>

                  <form onSubmit={(e) => void handleActivateKycAccounts(e)} className="space-y-3.5">
                    {!user.phone && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          inputMode="tel"
                          value={kycPhone}
                          onChange={(e) => setKycPhone(e.target.value)}
                          placeholder="08031234567"
                          className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    )}

                    {monnifyConfigured && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setKycType('nin')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                              kycType === 'nin'
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Use NIN (Recommended)
                          </button>
                          <button
                            type="button"
                            onClick={() => setKycType('bvn')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                              kycType === 'bvn'
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Use BVN
                          </button>
                        </div>
                        <input
                          type="password"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={11}
                          value={kycNumber}
                          onChange={(e) => setKycNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
                          placeholder={`Enter 11-digit ${kycType.toUpperCase()}`}
                          className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sent once securely to the CBN-licensed banking partner to issue your dedicated NIBSS accounts — never saved by Babadata.
                        </p>
                      </div>
                    )}

                    {error && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={activatingKyc}
                      className="w-full min-h-[46px] rounded-2xl bg-[#0B1F4B] dark:bg-blue-600 hover:opacity-95 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2"
                    >
                      {activatingKyc ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>{activatingKyc ? 'Activating Accounts...' : 'Generate My Dedicated Accounts'}</span>
                    </button>
                  </form>
                </section>
              )}

              {/* Paystack One-Time Instant Bank Transfer (works for Starter & Registered Businesses) */}
              {paystackConfigured ? (
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <BadgeCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        Instant Bank Transfer (NIBSS)
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Generate a live one-time NIBSS account via Paystack for this deposit. Transfer from OPay, PalmPay, Moniepoint, Kuda, or any Nigerian bank to credit instantly.
                    </p>
                  </div>

                  {!requiresKyc && providerMessage && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900 rounded-xl px-3 py-2">
                      {providerMessage}
                    </p>
                  )}

                  {oneTimeAccount && (
                    <div className="rounded-2xl border border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {oneTimeAccount.bankName}
                          </span>
                          <p className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white tracking-wide">
                            {oneTimeAccount.accountNumber}
                          </p>
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                            {oneTimeAccount.accountName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Transfer exactly {formatNaira(amount)} · One-time NIBSS account
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyOneTimeAccount(oneTimeAccount.accountNumber)}
                          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 ${
                            copiedOneTime
                              ? 'bg-emerald-600 text-white'
                              : 'bg-blue-600 hover:bg-blue-700 text-white'
                          }`}
                        >
                          {copiedOneTime ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          <span>{copiedOneTime ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                      Amount to Deposit
                    </label>
                    <div className="grid grid-cols-4 gap-2 mb-3">
                      {FUND_PRESETS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setAmountInput(String(p))}
                          className={`min-h-[44px] rounded-xl border text-xs font-bold tabular-nums transition-all ${
                            amount === p
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {formatNaira(p)}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                        ₦
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={100}
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="w-full h-12 pl-9 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-base font-bold font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {!requiresKyc && error && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGenerateInstantTransfer()}
                    className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>
                      {submitting
                        ? 'Generating NIBSS Account...'
                        : `Get Instant Transfer Account for ${formatNaira(amount)}`}
                    </span>
                  </button>
                </section>
              ) : !monnifyConfigured ? (
                <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        Dedicated Bank Accounts Not Enabled Yet
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Babadata never shows unverified placeholder account numbers so your bank transfers never bounce.
                      </p>
                      {user.isAdmin ? (
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Add <span className="font-mono-tabular font-semibold">MONNIFY_API_KEY</span>,{' '}
                          <span className="font-mono-tabular font-semibold">MONNIFY_SECRET_KEY</span>, and{' '}
                          <span className="font-mono-tabular font-semibold">MONNIFY_CONTRACT_CODE</span> for permanent Moniepoint, Wema &amp; Sterling accounts, or{' '}
                          <span className="font-mono-tabular font-semibold">PAYSTACK_SECRET_KEY</span> for instant NIBSS transfers in{' '}
                          <strong>Settings → Secrets</strong>.
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Bank transfer settlement is currently being activated by the administrator. Please check back shortly.
                        </p>
                      )}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              Amount to Fund
            </label>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {FUND_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmountInput(String(p))}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold tabular-nums transition-all ${
                    amount === p
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {formatNaira(p)}
                </button>
              ))}
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                ₦
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={100}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full h-12 pl-9 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-base font-bold font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <form onSubmit={(e) => void handleCardCheckout(e)} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                {paystackConfigured
                  ? 'Cards, USSD, and instant bank payments are processed securely on Paystack Checkout. Babadata never handles or stores card details.'
                  : user.isAdmin
                    ? 'Add PAYSTACK_SECRET_KEY in Settings → Secrets to enable live Paystack Card Checkout.'
                    : 'Card payment gateway is currently being activated by the administrator.'}
              </span>
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !paystackConfigured}
              className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Pay {formatNaira(amount)} via Paystack</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
