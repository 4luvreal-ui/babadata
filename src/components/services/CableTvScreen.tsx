import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookUser, CheckCircle2, Loader2, Tv } from 'lucide-react';
import {
  Beneficiary,
  CablePackage,
  CableProviderId,
  ServiceType,
  Transaction,
  UserAccount,
} from '../../types/vtu';
import { CABLE_PACKAGES } from '../../data/mockData';
import { purchaseCableSubscription, verifyCableSmartcard } from '../../services/vtuApi';
import { findRecentDuplicateTransaction, formatNaira } from '../../utils/format';
import { CableLogo } from '../ui/NetworkLogo';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PinModal } from '../ui/PinModal';
import { ContactPickerModal } from '../ui/ContactPickerModal';

interface CableTvScreenProps {
  user: UserAccount;
  walletBalance: number;
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  isOffline: boolean;
  prefillSmartcard?: string;
  prefillProvider?: CableProviderId;
  onBack: () => void;
  onSaveBeneficiary: (ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>) => void;
  onTransactionCreated: (tx: Transaction) => void;
}

const PROVIDERS: Array<{ id: CableProviderId; label: string }> = [
  { id: CableProviderId.DSTV, label: 'DStv' },
  { id: CableProviderId.GOTV, label: 'GOtv' },
  { id: CableProviderId.STARTIMES, label: 'StarTimes' },
];

export const CableTvScreen: React.FC<CableTvScreenProps> = ({
  user,
  walletBalance,
  transactions,
  beneficiaries,
  isOffline,
  prefillSmartcard,
  prefillProvider,
  onBack,
  onSaveBeneficiary,
  onTransactionCreated,
}) => {
  const [provider, setProvider] = useState<CableProviderId>(prefillProvider || CableProviderId.DSTV);
  const [smartcard, setSmartcard] = useState(prefillSmartcard || '');
  const [verifying, setVerifying] = useState(false);
  const [verifiedInfo, setVerifiedInfo] = useState<{ customerName: string; currentBouquet: string } | null>(null);
  const [selectedPkg, setSelectedPkg] = useState<CablePackage | null>(null);
  const [saveCard, setSaveCard] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const packages = useMemo(
    () => CABLE_PACKAGES.filter((p) => p.provider === provider),
    [provider]
  );

  const handleVerify = async () => {
    setError('');
    setVerifiedInfo(null);
    setVerifying(true);
    try {
      const res = await verifyCableSmartcard(provider, smartcard, isOffline);
      setVerifiedInfo(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify smartcard.');
    } finally {
      setVerifying(false);
    }
  };

  const handleReview = (pkg: CablePackage) => {
    setError('');
    if (!verifiedInfo) {
      setError('Verify your smartcard / IUC number first so we confirm the customer name.');
      return;
    }
    setSelectedPkg(pkg);
    setConfirmOpen(true);
  };

  const executePurchase = async () => {
    if (!selectedPkg || !verifiedInfo) return;
    setLoading(true);
    setError('');
    try {
      const tx = await purchaseCableSubscription({
        pkg: selectedPkg,
        smartcard: smartcard.replace(/\D/g, ''),
        customerName: verifiedInfo.customerName,
        currentBalance: walletBalance,
        isOffline,
      });

      if (saveCard) {
        onSaveBeneficiary({
          label: `${verifiedInfo.customerName.split(' ')[0]} ${provider.toUpperCase()}`,
          type: 'smartcard',
          value: smartcard.replace(/\D/g, ''),
          provider,
        });
      }

      setPinOpen(false);
      onTransactionCreated(tx);
    } catch (err) {
      setPinOpen(false);
      setError(err instanceof Error ? err.message : 'Cable renewal failed.');
    } finally {
      setLoading(false);
    }
  };

  const duplicateTx =
    selectedPkg && smartcard
      ? findRecentDuplicateTransaction(
          transactions,
          ServiceType.CABLE,
          smartcard.replace(/\D/g, ''),
          selectedPkg.sellingPrice
        )
      : null;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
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
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Cable TV</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            DStv, GOtv &amp; StarTimes · Balance: {formatNaira(walletBalance)}
          </p>
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        {/* Provider Selector */}
        <div className="grid grid-cols-3 gap-2.5">
          {PROVIDERS.map((p) => {
            const active = provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setProvider(p.id);
                  setVerifiedInfo(null);
                  setSelectedPkg(null);
                  setError('');
                }}
                className={`min-h-[76px] rounded-2xl border p-3 flex flex-col items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <CableLogo provider={p.id} size="sm" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {p.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Smartcard / IUC */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Smartcard / IUC Number
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Tv className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                value={smartcard}
                onChange={(e) => {
                  setSmartcard(e.target.value.replace(/\D/g, '').slice(0, 14));
                  setVerifiedInfo(null);
                  setError('');
                }}
                placeholder="e.g. 7029481023"
                className="w-full h-12 pl-10 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="min-h-[48px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <BookUser className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Saved</span>
              </button>
              <button
                type="button"
                disabled={verifying || smartcard.length < 6}
                onClick={handleVerify}
                className="min-h-[48px] px-5 rounded-2xl bg-[#0B1F4B] dark:bg-blue-600 hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{verifying ? 'Checking...' : 'Verify Name'}</span>
              </button>
            </div>
          </div>
        </div>

        {verifiedInfo && (
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                  {verifiedInfo.customerName}
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                  Current bouquet: {verifiedInfo.currentBouquet}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={saveCard}
                onChange={(e) => setSaveCard(e.target.checked)}
                className="accent-emerald-600"
              />
              Save
            </label>
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}
      </div>

      {/* Packages */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Select {PROVIDERS.find((p) => p.id === provider)?.label} Bouquet
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {packages.map((pkg) => (
            <button
              key={pkg.id}
              type="button"
              onClick={() => handleReview(pkg)}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 p-4 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-all min-h-[72px]"
            >
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{pkg.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{pkg.duration}</p>
              </div>
              <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                {formatNaira(pkg.sellingPrice)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <ContactPickerModal
        open={pickerOpen}
        type="smartcard"
        beneficiaries={beneficiaries}
        onClose={() => setPickerOpen(false)}
        onSelect={(val, prov) => {
          setSmartcard(val);
          if (prov && Object.values(CableProviderId).includes(prov as CableProviderId)) {
            setProvider(prov as CableProviderId);
          }
          setVerifiedInfo(null);
        }}
      />

      {selectedPkg && verifiedInfo && (
        <>
          <ConfirmSheet
            open={confirmOpen}
            title="Confirm Cable Renewal"
            amount={selectedPkg.sellingPrice}
            walletBalance={walletBalance}
            duplicateTx={duplicateTx}
            rows={[
              { label: 'Package', value: selectedPkg.name, highlight: true },
              { label: 'Smartcard / IUC', value: smartcard },
              { label: 'Customer Name', value: verifiedInfo.customerName },
              { label: 'Service Fee', value: '₦0' },
            ]}
            onClose={() => setConfirmOpen(false)}
            onConfirm={() => {
              setConfirmOpen(false);
              setPinOpen(true);
            }}
          />

          <PinModal
            open={pinOpen}
            amount={selectedPkg.sellingPrice}
            actionLabel={`${selectedPkg.name} · ${smartcard}`}
            pinHash={user.pinHash}
            pinSalt={user.pinSalt}
            biometricEnabled={user.biometricEnabled}
            loading={loading}
            onClose={() => setPinOpen(false)}
            onAuthorized={executePurchase}
          />
        </>
      )}
    </div>
  );
};
