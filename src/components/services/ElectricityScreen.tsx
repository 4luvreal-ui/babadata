import React, { useState } from 'react';
import { ArrowLeft, BookUser, CheckCircle2, Loader2, Zap } from 'lucide-react';
import {
  Beneficiary,
  DiscoId,
  ServiceType,
  Transaction,
  UserAccount,
} from '../../types/vtu';
import { ELECTRICITY_DISCOS } from '../../data/mockData';
import { purchaseElectricityToken, verifyElectricityMeter } from '../../services/vtuApi';
import { findRecentDuplicateTransaction, formatNaira } from '../../utils/format';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PinModal } from '../ui/PinModal';
import { ContactPickerModal } from '../ui/ContactPickerModal';

interface ElectricityScreenProps {
  user: UserAccount;
  walletBalance: number;
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  isOffline: boolean;
  prefillMeter?: string;
  prefillDisco?: DiscoId;
  onBack: () => void;
  onSaveBeneficiary: (ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>) => void;
  onTransactionCreated: (tx: Transaction) => void;
}

const PRESETS = [2000, 5000, 10000, 20000];

export const ElectricityScreen: React.FC<ElectricityScreenProps> = ({
  user,
  walletBalance,
  transactions,
  beneficiaries,
  isOffline,
  prefillMeter,
  prefillDisco,
  onBack,
  onSaveBeneficiary,
  onTransactionCreated,
}) => {
  const [discoId, setDiscoId] = useState<DiscoId>(prefillDisco || DiscoId.IKEDC);
  const [meterType, setMeterType] = useState<'Prepaid' | 'Postpaid'>('Prepaid');
  const [meterNumber, setMeterNumber] = useState(prefillMeter || '');
  const [amountInput, setAmountInput] = useState('5000');
  const [verifying, setVerifying] = useState(false);
  const [verifiedCustomer, setVerifiedCustomer] = useState<{
    customerName: string;
    address: string;
  } | null>(null);
  const [saveMeter, setSaveMeter] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedDisco =
    ELECTRICITY_DISCOS.find((d) => d.id === discoId) || ELECTRICITY_DISCOS[0];
  const amount = Math.floor(Number(amountInput) || 0);

  const handleVerify = async () => {
    setError('');
    setVerifiedCustomer(null);
    setVerifying(true);
    try {
      const info = await verifyElectricityMeter(discoId, meterNumber, meterType, isOffline);
      setVerifiedCustomer(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify meter number.');
    } finally {
      setVerifying(false);
    }
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!verifiedCustomer) {
      setError('Verify your meter number first to confirm the customer name.');
      return;
    }
    if (amount < 1000 || amount > 200000) {
      setError('Electricity payment must be between ₦1,000 and ₦200,000.');
      return;
    }
    setConfirmOpen(true);
  };

  const executePurchase = async () => {
    if (!verifiedCustomer) return;
    setLoading(true);
    setError('');
    try {
      const tx = await purchaseElectricityToken({
        discoShort: selectedDisco.shortName,
        discoFull: selectedDisco.fullName,
        meterNumber: meterNumber.replace(/\D/g, ''),
        meterType,
        customerName: verifiedCustomer.customerName,
        amount,
        currentBalance: walletBalance,
        isOffline,
      });

      if (saveMeter) {
        onSaveBeneficiary({
          label: `${selectedDisco.shortName} (${verifiedCustomer.customerName.split(' ')[0]})`,
          type: 'meter',
          value: meterNumber.replace(/\D/g, ''),
          provider: discoId,
        });
      }

      setPinOpen(false);
      onTransactionCreated(tx);
    } catch (err) {
      setPinOpen(false);
      setError(err instanceof Error ? err.message : 'Electricity payment failed.');
    } finally {
      setLoading(false);
    }
  };

  const duplicateTx =
    meterNumber && amount >= 1000
      ? findRecentDuplicateTransaction(
          transactions,
          ServiceType.ELECTRICITY,
          meterNumber.replace(/\D/g, ''),
          amount
        )
      : null;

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
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Electricity</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Instant prepaid tokens &amp; postpaid bills · Balance: {formatNaira(walletBalance)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleReview}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
      >
        {/* DisCo Dropdown */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Distribution Company (DisCo)
          </label>
          <select
            value={discoId}
            onChange={(e) => {
              setDiscoId(e.target.value as DiscoId);
              setVerifiedCustomer(null);
            }}
            className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
          >
            {ELECTRICITY_DISCOS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.shortName} — {d.fullName} ({d.region})
              </option>
            ))}
          </select>
        </div>

        {/* Prepaid / Postpaid toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
          {(['Prepaid', 'Postpaid'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setMeterType(type);
                setVerifiedCustomer(null);
              }}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-colors ${
                meterType === type
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Meter input */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Meter Number
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Zap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                value={meterNumber}
                onChange={(e) => {
                  setMeterNumber(e.target.value.replace(/\D/g, '').slice(0, 13));
                  setVerifiedCustomer(null);
                  setError('');
                }}
                placeholder="e.g. 45092817263"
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
                disabled={verifying || meterNumber.length < 6}
                onClick={handleVerify}
                className="min-h-[48px] px-5 rounded-2xl bg-[#0B1F4B] dark:bg-blue-600 hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{verifying ? 'Verifying...' : 'Verify Meter'}</span>
              </button>
            </div>
          </div>
        </div>

        {verifiedCustomer && (
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                  {verifiedCustomer.customerName}
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                  {verifiedCustomer.address}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={saveMeter}
                onChange={(e) => setSaveMeter(e.target.checked)}
                className="accent-emerald-600"
              />
              Save
            </label>
          </div>
        )}

        {/* Amount */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            Amount
          </label>
          <div className="grid grid-cols-4 gap-2.5 mb-3">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAmountInput(String(p))}
                className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold tabular-nums transition-all ${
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
              min={1000}
              max={200000}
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
          type="submit"
          className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-all"
        >
          Review Payment · {formatNaira(amount)}
        </button>
      </form>

      <ContactPickerModal
        open={pickerOpen}
        type="meter"
        beneficiaries={beneficiaries}
        onClose={() => setPickerOpen(false)}
        onSelect={(val, prov) => {
          setMeterNumber(val);
          if (prov && Object.values(DiscoId).includes(prov as DiscoId)) {
            setDiscoId(prov as DiscoId);
          }
          setVerifiedCustomer(null);
        }}
      />

      {verifiedCustomer && (
        <>
          <ConfirmSheet
            open={confirmOpen}
            title="Confirm Electricity Payment"
            amount={amount}
            walletBalance={walletBalance}
            duplicateTx={duplicateTx}
            rows={[
              { label: 'DisCo', value: `${selectedDisco.shortName} (${meterType})`, highlight: true },
              { label: 'Meter Number', value: meterNumber },
              { label: 'Customer Name', value: verifiedCustomer.customerName },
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
            amount={amount}
            actionLabel={`${selectedDisco.shortName} ${meterType} · ${meterNumber}`}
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
