import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookmarkPlus, BookUser, Phone } from 'lucide-react';
import {
  Beneficiary,
  NetworkId,
  ServiceType,
  Transaction,
  UserAccount,
} from '../../types/vtu';
import {
  detectNigerianNetwork,
  findRecentDuplicateTransaction,
  formatNaira,
  getNetworkName,
  isValidNigerianPhone,
  normalizeNigerianPhone,
} from '../../utils/format';
import { purchaseAirtime } from '../../services/vtuApi';
import { NetworkLogo } from '../ui/NetworkLogo';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PinModal } from '../ui/PinModal';
import { ContactPickerModal } from '../ui/ContactPickerModal';

interface BuyAirtimeScreenProps {
  user: UserAccount;
  walletBalance: number;
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  isOffline: boolean;
  prefillPhone?: string;
  prefillNetwork?: NetworkId;
  onBack: () => void;
  onSaveBeneficiary: (ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>) => void;
  onTransactionCreated: (tx: Transaction) => void;
}

const NETWORKS: NetworkId[] = [
  NetworkId.MTN,
  NetworkId.AIRTEL,
  NetworkId.GLO,
  NetworkId.NINE_MOBILE,
];

const AMOUNT_PRESETS = [100, 200, 500, 1000];

export const BuyAirtimeScreen: React.FC<BuyAirtimeScreenProps> = ({
  user,
  walletBalance,
  transactions,
  beneficiaries,
  isOffline,
  prefillPhone,
  prefillNetwork,
  onBack,
  onSaveBeneficiary,
  onTransactionCreated,
}) => {
  const [network, setNetwork] = useState<NetworkId>(prefillNetwork || NetworkId.MTN);
  const [manualNetwork, setManualNetwork] = useState(Boolean(prefillNetwork));
  const [phone, setPhone] = useState(prefillPhone || '');
  const [amountInput, setAmountInput] = useState('500');
  const [saveAsBeneficiary, setSaveAsBeneficiary] = useState(false);
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [autoDetectedNote, setAutoDetectedNote] = useState('');

  useEffect(() => {
    if (prefillPhone) {
      const detected = detectNigerianNetwork(prefillPhone);
      if (detected && !prefillNetwork) {
        setNetwork(detected);
      }
    }
  }, [prefillPhone, prefillNetwork]);

  const handlePhoneChange = (raw: string) => {
    const clean = normalizeNigerianPhone(raw);
    setPhone(clean);
    setError('');
    if (!manualNetwork) {
      const detected = detectNigerianNetwork(clean);
      if (detected) {
        setNetwork(detected);
        setAutoDetectedNote(`Detected ${getNetworkName(detected)} prefix`);
      } else {
        setAutoDetectedNote('');
      }
    }
  };

  const amount = Math.floor(Number(amountInput) || 0);
  const duplicateTx =
    isValidNigerianPhone(phone) && amount >= 50
      ? findRecentDuplicateTransaction(transactions, ServiceType.AIRTIME, phone, amount)
      : null;

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidNigerianPhone(phone)) {
      setError('Enter a valid 11-digit Nigerian phone number (e.g. 0803 123 4567).');
      return;
    }
    if (amount < 50 || amount > 50000) {
      setError('Airtime amount must be between ₦50 and ₦50,000.');
      return;
    }
    setConfirmOpen(true);
  };

  const executePurchase = async () => {
    setLoading(true);
    setError('');
    try {
      const tx = await purchaseAirtime({
        network,
        phone,
        amount,
        currentBalance: walletBalance,
        isOffline,
      });

      if (saveAsBeneficiary) {
        onSaveBeneficiary({
          label: beneficiaryName.trim() || `${getNetworkName(network)} ${phone.slice(-4)}`,
          type: 'phone',
          value: phone,
          provider: network,
        });
      }

      setPinOpen(false);
      onTransactionCreated(tx);
    } catch (err) {
      setPinOpen(false);
      setError(err instanceof Error ? err.message : 'Unable to complete purchase.');
    } finally {
      setLoading(false);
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
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Buy Airtime</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Instant VTU recharge · Balance: {formatNaira(walletBalance)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleReview}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-6"
      >
        {/* Network selector */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Select Network
            </label>
            {autoDetectedNote && (
              <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {autoDetectedNote}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {NETWORKS.map((net) => {
              const selected = network === net;
              return (
                <button
                  key={net}
                  type="button"
                  onClick={() => {
                    setNetwork(net);
                    setManualNetwork(true);
                    setAutoDetectedNote('');
                  }}
                  className={`min-h-[76px] rounded-2xl border p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all ${
                    selected
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <NetworkLogo network={net} size="sm" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {getNetworkName(net)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Phone input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Phone Number
            </label>
            <button
              type="button"
              onClick={() => setPhone(user.phone)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Use my number
            </button>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="0803 123 4567"
                className="w-full h-12 pl-10 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="min-h-[48px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <BookUser className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Contacts</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            Tip: End number with 8888 to test Pending or 9999 to test Failed + Auto-Refund.
          </p>
        </div>

        {/* Amount presets & custom */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            Amount
          </label>
          <div className="grid grid-cols-4 gap-2.5 mb-3">
            {AMOUNT_PRESETS.map((preset) => {
              const active = amount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountInput(String(preset));
                    setError('');
                  }}
                  className={`min-h-[46px] rounded-xl border text-sm font-bold tabular-nums transition-all ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 hover:border-blue-400'
                  }`}
                >
                  {formatNaira(preset)}
                </button>
              );
            })}
          </div>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
              ₦
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={50}
              max={50000}
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setError('');
              }}
              placeholder="Enter custom amount"
              className="w-full h-12 pl-9 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-base font-bold font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {/* Save beneficiary */}
        <div className="pt-1 space-y-2.5">
          <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[40px]">
            <input
              type="checkbox"
              checked={saveAsBeneficiary}
              onChange={(e) => setSaveAsBeneficiary(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <BookmarkPlus className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Save this number to Beneficiaries
            </span>
          </label>
          {saveAsBeneficiary && (
            <input
              type="text"
              value={beneficiaryName}
              onChange={(e) => setBeneficiaryName(e.target.value)}
              placeholder="Nickname (e.g. Mom's MTN)"
              className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          )}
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
          Review Purchase · {formatNaira(amount)}
        </button>
      </form>

      <ContactPickerModal
        open={pickerOpen}
        type="phone"
        beneficiaries={beneficiaries}
        onClose={() => setPickerOpen(false)}
        onSelect={(val, provider) => {
          handlePhoneChange(val);
          if (provider && NETWORKS.includes(provider as NetworkId)) {
            setNetwork(provider as NetworkId);
          }
        }}
      />

      <ConfirmSheet
        open={confirmOpen}
        title="Confirm Airtime Purchase"
        amount={amount}
        walletBalance={walletBalance}
        duplicateTx={duplicateTx}
        rows={[
          { label: 'Network', value: getNetworkName(network) },
          { label: 'Recipient', value: phone },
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
        actionLabel={`${getNetworkName(network)} Airtime to ${phone}`}
        pinHash={user.pinHash}
        pinSalt={user.pinSalt}
        biometricEnabled={user.biometricEnabled}
        loading={loading}
        onClose={() => setPinOpen(false)}
        onAuthorized={executePurchase}
      />
    </div>
  );
};
