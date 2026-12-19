import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  PlugZap,
  Plus,
  RefreshCw,
  Save,
  Server,
  TrendingUp,
} from 'lucide-react';
import {
  DataPlan,
  DataPlanCategory,
  NetworkId,
  ServiceType,
  Transaction,
  TxStatus,
} from '../../types/vtu';
import { BASE_ADMIN_METRICS } from '../../data/mockData';
import { formatNaira, getNetworkName } from '../../utils/format';
import { fetchMeledataPlans, fetchProviderStatus, type MeledataPlanItem } from '../../services/vtuApi';
import {
  applyMarginToPlans,
  calculateMarginPercent,
  calculateSellingPrice,
  DEFAULT_MARGIN_PERCENT,
  syncMeledataPlansWithMargin,
} from '../../utils/pricing';

interface AdminDashboardProps {
  dataPlans: DataPlan[];
  transactions: Transaction[];
  onBack: () => void;
  onUpdatePlan: (updated: DataPlan) => void;
  onAddPlan: (plan: DataPlan) => void;
  onBulkSavePlans: (plans: DataPlan[]) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onResolvePending: (tx: Transaction, outcome: 'success' | 'failed') => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  dataPlans,
  transactions,
  onBack,
  onUpdatePlan,
  onAddPlan,
  onBulkSavePlans,
  onSeedCatalog,
  onResolvePending,
}) => {
  const [tab, setTab] = useState<'pricing' | 'transactions'>('pricing');
  const [networkFilter, setNetworkFilter] = useState<'all' | NetworkId>('all');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [draftSelling, setDraftSelling] = useState('');
  const [draftReseller, setDraftReseller] = useState('');
  const [draftProviderPlanId, setDraftProviderPlanId] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [seedNote, setSeedNote] = useState('');
  const [providerStatus, setProviderStatus] = useState<{
    providerName: string;
    meledataConfigured: boolean;
    meledataBaseUrl: string;
    paystackConfigured: boolean;
    monnifyConfigured: boolean;
  } | null>(null);
  const [testingProvider, setTestingProvider] = useState(false);
  const [meledataPlans, setMeledataPlans] = useState<MeledataPlanItem[] | null>(null);
  const [providerTestMsg, setProviderTestMsg] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [addingPlan, setAddingPlan] = useState(false);
  const [newNet, setNewNet] = useState<NetworkId>(NetworkId.MTN);
  const [newCat, setNewCat] = useState<DataPlanCategory>(DataPlanCategory.SME);
  const [newSize, setNewSize] = useState('4GB');
  const [newValidity] = useState('30 Days');
  const [newReseller, setNewReseller] = useState('1020');
  const [newSelling, setNewSelling] = useState(() =>
    String(calculateSellingPrice(1020, DEFAULT_MARGIN_PERCENT))
  );
  const [targetMargin, setTargetMargin] = useState(String(DEFAULT_MARGIN_PERCENT));
  const [applyingMargin, setApplyingMargin] = useState(false);

  useEffect(() => {
    void fetchProviderStatus().then(setProviderStatus);
  }, []);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/meledata`
      : '/api/webhooks/meledata';

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleTestMeledata = async () => {
    setTestingProvider(true);
    setProviderTestMsg('');
    try {
      const status = await fetchProviderStatus();
      setProviderStatus(status);
      const result = await fetchMeledataPlans();
      setMeledataPlans(result.plans);
      const balText =
        result.walletBalance !== null && result.walletBalance !== undefined
          ? ` · MeleData Wallet: ${formatNaira(Number(result.walletBalance))}`
          : '';
      if (result.plans.length > 0) {
        setProviderTestMsg(
          `Connected to MeleData · loaded ${result.plans.length} provider plans${balText}.`
        );
      } else {
        setProviderTestMsg(
          `${result.diagnostic || 'Connected to MeleData.'}${balText}`
        );
      }
    } catch (err) {
      setMeledataPlans(null);
      setProviderTestMsg(err instanceof Error ? err.message : 'Unable to connect to MeleData.');
    } finally {
      setTestingProvider(false);
    }
  };

  const metrics = useMemo(() => {
    const liveFunding = transactions
      .filter((t) => t.service === ServiceType.WALLET_FUND && t.status === TxStatus.SUCCESS)
      .reduce((acc, t) => acc + t.amount, 0);
    const liveSales = transactions
      .filter((t) => t.service !== ServiceType.WALLET_FUND && t.status === TxStatus.SUCCESS)
      .reduce((acc, t) => acc + t.amount, 0);
    const liveProfit = transactions
      .filter((t) => t.service !== ServiceType.WALLET_FUND && t.status === TxStatus.SUCCESS)
      .reduce((acc, t) => acc + Math.max(0, t.amount - t.costPrice), 0);
    const liveFailed = transactions.filter((t) => t.status === TxStatus.FAILED).length;

    return {
      totalUsers: BASE_ADMIN_METRICS.totalUsers,
      walletFunding: BASE_ADMIN_METRICS.totalWalletFunding + liveFunding,
      totalSales: BASE_ADMIN_METRICS.totalSales + liveSales,
      totalProfit: BASE_ADMIN_METRICS.totalProfit + liveProfit,
      failedCount: BASE_ADMIN_METRICS.failedCount + liveFailed,
    };
  }, [transactions]);

  const visiblePlans = useMemo(
    () => dataPlans.filter((p) => networkFilter === 'all' || p.network === networkFilter),
    [dataPlans, networkFilter]
  );

  const startEdit = (plan: DataPlan) => {
    setEditingPlanId(plan.id);
    setDraftSelling(String(plan.sellingPrice));
    setDraftReseller(String(plan.resellerPrice));
    setDraftProviderPlanId(plan.providerPlanId ? String(plan.providerPlanId) : '');
  };

  const saveEdit = (plan: DataPlan) => {
    const selling = Math.max(50, Math.floor(Number(draftSelling) || plan.sellingPrice));
    const reseller = Math.max(20, Math.floor(Number(draftReseller) || plan.resellerPrice));
    const parsedPlanId = Math.floor(Number(draftProviderPlanId) || 0);
    onUpdatePlan({
      ...plan,
      sellingPrice: selling,
      resellerPrice: reseller,
      providerPlanId: parsedPlanId > 0 ? parsedPlanId : undefined,
    });
    setEditingPlanId(null);
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSize.trim()) return;
    onAddPlan({
      id: `${newNet}-${newCat.toLowerCase()}-${Date.now()}`,
      network: newNet,
      category: newCat,
      size: newSize.trim(),
      validity: newValidity,
      resellerPrice: Math.max(10, Number(newReseller) || 100),
      sellingPrice: Math.max(20, Number(newSelling) || 120),
      active: true,
    });
    setAddingPlan(false);
  };

  const parsedTargetMargin = useMemo(() => {
    const num = Number(targetMargin);
    return Number.isFinite(num) && num >= 0 && num <= 500 ? num : DEFAULT_MARGIN_PERCENT;
  }, [targetMargin]);

  const handleApplyMarginAll = async () => {
    setApplyingMargin(true);
    setSeedNote('');
    try {
      if (meledataPlans && meledataPlans.length > 0) {
        const result = syncMeledataPlansWithMargin(meledataPlans, dataPlans, parsedTargetMargin);
        await onBulkSavePlans(result.mergedPlans);
        setSeedNote(
          `Positioned all ${result.mergedPlans.length} plans at ${parsedTargetMargin}% margin (${result.matchedCount} mapped, ${result.addedCount} added from MeleData) and saved to Firestore.`
        );
      } else {
        const updatedPlans = applyMarginToPlans(dataPlans, parsedTargetMargin);
        await onBulkSavePlans(updatedPlans);
        setSeedNote(
          `Positioned all ${updatedPlans.length} plans at ${parsedTargetMargin}% margin and saved to Firestore.`
        );
      }
      setTimeout(() => setSeedNote(''), 5000);
    } catch (err) {
      setSeedNote(err instanceof Error ? err.message : 'Unable to apply margin across plans.');
    } finally {
      setApplyingMargin(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setSeedNote('');
    try {
      await onSeedCatalog();
      setSeedNote('Catalog synced to Firestore.');
      setTimeout(() => setSeedNote(''), 3000);
    } catch (err) {
      setSeedNote(err instanceof Error ? err.message : 'Unable to sync catalog.');
    } finally {
      setSeeding(false);
    }
  };

  const pendingOrFailed = transactions.filter(
    (t) => t.status === TxStatus.PENDING || t.status === TxStatus.FAILED
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Owner &amp; Reseller Console
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage reseller cost prices, customer margins, and live VTU/payment gateway status
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('pricing')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-bold transition-colors ${
              tab === 'pricing'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Data Plans &amp; Margins
          </button>
          <button
            type="button"
            onClick={() => setTab('transactions')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-bold transition-colors ${
              tab === 'transactions'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Pending &amp; Failed ({pendingOrFailed.length})
          </button>
        </div>
      </div>

      {/* Live Gateway Integration Banner */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-slate-900 dark:text-white">
                  API Gateway Status
                </p>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    providerStatus?.meledataConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  MeleData: {providerStatus?.meledataConfigured ? 'Live Token Ready' : 'Sandbox Fallback'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    providerStatus?.paystackConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Paystack: {providerStatus?.paystackConfigured ? 'Live Key Ready' : 'Not Configured'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    providerStatus?.monnifyConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Monnify: {providerStatus?.monnifyConfigured ? 'Live Accounts Ready' : 'Not Configured'}
                </span>
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                Add <span className="font-mono-tabular font-semibold">MELEDATA_API_TOKEN</span>,{' '}
                <span className="font-mono-tabular font-semibold">PAYSTACK_SECRET_KEY</span>, and{' '}
                <span className="font-mono-tabular font-semibold">MONNIFY_API_KEY / SECRET_KEY / CONTRACT_CODE</span> in{' '}
                <strong className="text-slate-700 dark:text-slate-200">Settings &rarr; Secrets</strong> (never stored in browser code).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={testingProvider}
              onClick={handleTestMeledata}
              className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <PlugZap className="w-4 h-4" />
              <span>{testingProvider ? 'Testing...' : 'Test MeleData API'}</span>
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
            >
              <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{seeding ? 'Syncing...' : 'Sync Plans'}</span>
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                MeleData Webhook URL:
              </span>
              <code className="font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg truncate">
                {webhookUrl}
              </code>
            </div>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="min-h-[32px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedWebhook ? 'Copied' : 'Copy Webhook'}</span>
            </button>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
              Paystack DVA Webhook URL:
            </span>
            <code className="font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg truncate">
              {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/paystack` : '/api/webhooks/paystack'}
            </code>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
              Monnify Webhook URL:
            </span>
            <code className="font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg truncate">
              {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/monnify` : '/api/webhooks/monnify'}
            </code>
          </div>
        </div>

        {providerTestMsg && (
          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">{providerTestMsg}</p>
        )}

        {meledataPlans && meledataPlans.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Live MeleData Plans Loaded ({meledataPlans.length}):
              </p>
              <button
                type="button"
                disabled={applyingMargin}
                onClick={() => void handleApplyMarginAll()}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {applyingMargin
                    ? 'Syncing...'
                    : `Auto-Map & Apply ${parsedTargetMargin}% Margin`}
                </span>
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
                {meledataPlans.map((mp) => (
                  <div
                    key={String(mp.id)}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      #{mp.id} · {mp.network || ''} {mp.name || mp.plan || ''}
                    </span>
                    {(mp.amount || mp.price) && (
                      <span className="font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        ₦{Number(mp.amount || mp.price).toLocaleString()}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      {seedNote && (
        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{seedNote}</p>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard label="Total Users" value={metrics.totalUsers.toLocaleString()} />
        <KpiCard label="Wallet Funding" value={formatNaira(metrics.walletFunding)} />
        <KpiCard label="Total Sales" value={formatNaira(metrics.totalSales)} />
        <KpiCard label="Net Profit" value={formatNaira(metrics.totalProfit)} tone="green" />
        <KpiCard label="Failed Txns" value={String(metrics.failedCount)} tone="red" />
      </div>

      {tab === 'pricing' ? (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['all', NetworkId.MTN, NetworkId.AIRTEL, NetworkId.GLO, NetworkId.NINE_MOBILE] as const).map(
                (net) => (
                  <button
                    key={net}
                    type="button"
                    onClick={() => setNetworkFilter(net)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                      networkFilter === net
                        ? 'bg-[#0B1F4B] dark:bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {net === 'all' ? 'All Networks' : getNetworkName(net)}
                  </button>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 h-10">
                <label
                  htmlFor="target-margin-input"
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  Margin %
                </label>
                <input
                  id="target-margin-input"
                  type="number"
                  step="0.01"
                  min="0"
                  max="500"
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(e.target.value)}
                  className="w-16 h-7 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular font-bold text-right"
                />
                <button
                  type="button"
                  disabled={applyingMargin}
                  onClick={() => void handleApplyMarginAll()}
                  className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold whitespace-nowrap"
                >
                  {applyingMargin ? 'Applying...' : 'Apply to All'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setAddingPlan((v) => !v)}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Plan</span>
              </button>
            </div>
          </div>

          {addingPlan && (
            <form
              onSubmit={handleCreatePlan}
              className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Network</label>
                <select
                  value={newNet}
                  onChange={(e) => setNewNet(e.target.value as NetworkId)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value={NetworkId.MTN}>MTN</option>
                  <option value={NetworkId.AIRTEL}>Airtel</option>
                  <option value={NetworkId.GLO}>Glo</option>
                  <option value={NetworkId.NINE_MOBILE}>9mobile</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Category</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as DataPlanCategory)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  {Object.values(DataPlanCategory).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Size</label>
                <input
                  type="text"
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Reseller (₦)</label>
                <input
                  type="number"
                  value={newReseller}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setNewReseller(nextVal);
                    const cost = Number(nextVal);
                    if (Number.isFinite(cost) && cost >= 1) {
                      setNewSelling(String(calculateSellingPrice(cost, parsedTargetMargin)));
                    }
                  }}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Selling (₦)</label>
                <input
                  type="number"
                  value={newSelling}
                  onChange={(e) => setNewSelling(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                Create
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4 text-right">MeleData ID</th>
                  <th className="py-3 px-4 text-right">Reseller Cost</th>
                  <th className="py-3 px-4 text-right">Customer Price</th>
                  <th className="py-3 px-4 text-right">Margin</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {visiblePlans.map((plan) => {
                  const isEditing = editingPlanId === plan.id;
                  const margin =
                    (isEditing ? Number(draftSelling) || 0 : plan.sellingPrice) -
                    (isEditing ? Number(draftReseller) || 0 : plan.resellerPrice);
                  return (
                    <tr
                      key={plan.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {getNetworkName(plan.network)} {plan.size}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {plan.category} · {plan.validity}
                        </p>
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {isEditing ? (
                          <input
                            type="number"
                            value={draftProviderPlanId}
                            onChange={(e) => setDraftProviderPlanId(e.target.value)}
                            placeholder="e.g. 530"
                            className="w-20 h-9 px-2 text-right rounded-lg border border-blue-500 bg-white dark:bg-slate-900 font-bold"
                          />
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {plan.providerPlanId ? `#${plan.providerPlanId}` : '—'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {isEditing ? (
                          <input
                            type="number"
                            value={draftReseller}
                            onChange={(e) => setDraftReseller(e.target.value)}
                            className="w-20 h-9 px-2 text-right rounded-lg border border-blue-500 bg-white dark:bg-slate-900 font-bold"
                          />
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">
                            {formatNaira(plan.resellerPrice)}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              value={draftSelling}
                              onChange={(e) => setDraftSelling(e.target.value)}
                              className="w-20 h-9 px-2 text-right rounded-lg border border-blue-500 bg-white dark:bg-slate-900 font-bold"
                            />
                            <button
                              type="button"
                              title={`Set to +${parsedTargetMargin}%`}
                              onClick={() =>
                                setDraftSelling(
                                  String(
                                    calculateSellingPrice(
                                      Number(draftReseller) || plan.resellerPrice,
                                      parsedTargetMargin
                                    )
                                  )
                                )
                              }
                              className="h-9 px-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold"
                            >
                              +{parsedTargetMargin}%
                            </button>
                          </div>
                        ) : (
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatNaira(plan.sellingPrice)}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {(() => {
                          const effCost = isEditing ? Number(draftReseller) || 0 : plan.resellerPrice;
                          const effSell = isEditing ? Number(draftSelling) || 0 : plan.sellingPrice;
                          const pct = calculateMarginPercent(effCost, effSell);
                          return (
                            <div className="inline-flex flex-col items-end">
                              <span
                                className={`inline-flex items-center gap-1 font-bold ${
                                  margin >= 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                <TrendingUp className="w-3 h-3" />
                                {formatNaira(margin)}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                {pct.toFixed(2)}%
                              </span>
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => onUpdatePlan({ ...plan, active: !plan.active })}
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                            plan.active
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50'
                              : 'text-slate-500 bg-slate-100 dark:bg-slate-800'
                          }`}
                        >
                          {plan.active ? 'Active' : 'Paused'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => saveEdit(plan)}
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(plan)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {pendingOrFailed.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No pending or failed orders
              </p>
            </div>
          ) : (
            pendingOrFailed.map((tx) => (
              <div
                key={tx.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {tx.title} · {formatNaira(tx.amount)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {tx.reference} · {tx.recipient} ·{' '}
                    <span
                      className={
                        tx.status === TxStatus.PENDING
                          ? 'text-amber-600 font-semibold'
                          : 'text-red-600 font-semibold'
                      }
                    >
                      {tx.status.toUpperCase()}
                    </span>
                  </p>
                </div>

                {tx.status === TxStatus.PENDING ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onResolvePending(tx, 'success')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Confirm Delivery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolvePending(tx, 'failed')}
                      className="min-h-[38px] px-3.5 rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-bold"
                    >
                      Fail &amp; Auto-Refund
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {tx.autoRefunded ? 'Auto-refunded to user wallet' : 'Failed'}
                  </span>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  tone?: 'default' | 'green' | 'red';
}> = ({ label, value, tone = 'default' }) => (
  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
    <p
      className={`text-lg sm:text-xl font-extrabold tabular-nums mt-1 ${
        tone === 'green'
          ? 'text-emerald-600 dark:text-emerald-400'
          : tone === 'red'
            ? 'text-red-600 dark:text-red-400'
            : 'text-slate-900 dark:text-white'
      }`}
    >
      {value}
    </p>
  </div>
);
