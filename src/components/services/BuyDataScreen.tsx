import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookUser, Phone } from 'lucide-react';
import {
  Beneficiary,
  DataPlan,
  DataPlanCategory,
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
import { purchaseDataBundle } from '../../services/vtuApi';
import { NetworkLogo } from '../ui/NetworkLogo';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PinModal } from '../ui/PinModal';
import { ContactPickerModal } from '../ui/ContactPickerModal';
import { DataPlanSkeletonGrid } from '../ui/Skeletons';

interface BuyDataScreenProps {
  user: UserAccount;
  walletBalance: number;
  dataPlans: DataPlan[];
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  isOffline: boolean;
  prefillPhone?: string;
  prefillNetwork?: NetworkId;
  onBack: () => void;
  onTransactionCreated: (tx: Transaction) => void;
}

const NETWORKS: NetworkId[] = [
  NetworkId.MTN,
  NetworkId.AIRTEL,
  NetworkId.GLO,
  NetworkId.NINE_MOBILE,
];

const CATEGORIES: Array<'All' | DataPlanCategory> = [
  'All',
  DataPlanCategory.SME,
  DataPlanCategory.GIFTING,
  DataPlanCategory.CORPORATE,
  DataPlanCategory.DAILY,
  DataPlanCategory.WEEKLY,
  DataPlanCategory.MONTHLY,
];

export const BuyDataScreen: React.FC<BuyDataScreenProps> = ({
  user,
  walletBalance,
  dataPlans,
  transactions,
  beneficiaries,
  isOffline,
  prefillPhone,
  prefillNetwork,
  onBack,
  onTransactionCreated,
}) => {
  const [network, setNetwork] = useState<NetworkId>(prefillNetwork || NetworkId.MTN);
  const [category, setCategory] = useState<'All' | DataPlanCategory>('All');
  const [phone, setPhone] = useState(prefillPhone || user.phone);
  const [selectedPlan, setSelectedPlan] = useState<DataPlan | null>(null);
  const [switchingNetwork, setSwitchingNetwork] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefillPhone) {
      const detected = detectNigerianNetwork(prefillPhone);
      if (detected && !prefillNetwork) setNetwork(detected);
    }
  }, [prefillPhone, prefillNetwork]);

  const handleSelectNetwork = (net: NetworkId) => {
    if (net === network) return;
    setNetwork(net);
    setSelectedPlan(null);
    setSwitchingNetwork(true);
    setTimeout(() => setSwitchingNetwork(false), 180);
  };

  const handlePhoneChange = (raw: string) => {
    const clean = normalizeNigerianPhone(raw);
    setPhone(clean);
    setError('');
    const detected = detectNigerianNetwork(clean);
    if (detected) {
      setNetwork(detected);
    }
  };

  const filteredPlans = useMemo(() => {
    return dataPlans.filter(
      (p) =>
        p.active &&
        p.network === network &&
        (category === 'All' || p.category === category)
    );
  }, [dataPlans, network, category]);

  const duplicateTx =
    selectedPlan && isValidNigerianPhone(phone)
      ? findRecentDuplicateTransaction(
          transactions,
          ServiceType.DATA,
          phone,
          selectedPlan.sellingPrice
        )
      : null;

  const handleContinue = (plan: DataPlan) => {
    setError('');
    if (!isValidNigerianPhone(phone)) {
      setError('Enter a valid 11-digit Nigerian phone number before selecting a plan.');
      return;
    }
    setSelectedPlan(plan);
    setConfirmOpen(true);
  };

  const executePurchase = async () => {
    if (!selectedPlan) return;
    setLoading(true);
    setError('');
    try {
      const tx = await purchaseDataBundle({
        plan: selectedPlan,
        phone,
        currentBalance: walletBalance,
        isOffline,
      });
      setPinOpen(false);
      onTransactionCreated(tx);
    } catch (err) {
      setPinOpen(false);
      setError(err instanceof Error ? err.message : 'Unable to complete data purchase.');
    } finally {
      setLoading(false);
    }
  };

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
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Buy Data</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Instant data plans · Balance: {formatNaira(walletBalance)}
          </p>
        </div>
      </div>

      {/* Network & Recipient Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="grid grid-cols-4 gap-2.5">
          {NETWORKS.map((net) => {
            const selected = network === net;
            return (
              <button
                key={net}
                type="button"
                onClick={() => handleSelectNetwork(net)}
                className={`min-h-[72px] rounded-2xl border p-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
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

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="Recipient phone number"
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

        {error && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#0B1F4B] dark:bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Plans Grid */}
      {switchingNetwork ? (
        <DataPlanSkeletonGrid count={6} />
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No {category} plans on {getNetworkName(network)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch to &ldquo;All&rdquo; or pick another category tab above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredPlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => handleContinue(plan)}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 p-4 text-left flex flex-col justify-between gap-3 active:scale-[0.98] transition-all min-h-[118px]"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {plan.size}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {plan.category}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {plan.validity}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                  {formatNaira(plan.sellingPrice)}
                </span>
                {plan.popular && (
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Best value
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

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

      {selectedPlan && (
        <>
          <ConfirmSheet
            open={confirmOpen}
            title="Confirm Data Purchase"
            amount={selectedPlan.sellingPrice}
            walletBalance={walletBalance}
            duplicateTx={duplicateTx}
            rows={[
              {
                label: 'Bundle',
                value: `${getNetworkName(selectedPlan.network)} ${selectedPlan.size} (${selectedPlan.category})`,
                highlight: true,
              },
              { label: 'Validity', value: selectedPlan.validity },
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
            amount={selectedPlan.sellingPrice}
            actionLabel={`${getNetworkName(selectedPlan.network)} ${selectedPlan.size} for ${phone}`}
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
