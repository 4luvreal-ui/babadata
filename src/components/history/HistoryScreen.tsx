import React, { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { ServiceType, Transaction, TxStatus } from '../../types/vtu';
import { TransactionRow } from '../ui/TransactionRow';
import { TransactionSkeletonList } from '../ui/Skeletons';

interface HistoryScreenProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
}

const SERVICE_FILTERS: Array<{ id: 'all' | ServiceType; label: string }> = [
  { id: 'all', label: 'All Services' },
  { id: ServiceType.AIRTIME, label: 'Airtime' },
  { id: ServiceType.DATA, label: 'Data' },
  { id: ServiceType.CABLE, label: 'Cable TV' },
  { id: ServiceType.ELECTRICITY, label: 'Electricity' },
  { id: ServiceType.WALLET_FUND, label: 'Funding' },
  { id: ServiceType.BETTING, label: 'Betting' },
  { id: ServiceType.EDUCATION, label: 'Education' },
];

const STATUS_FILTERS: Array<{ id: 'all' | TxStatus; label: string }> = [
  { id: 'all', label: 'All Statuses' },
  { id: TxStatus.SUCCESS, label: 'Success' },
  { id: TxStatus.PENDING, label: 'Pending' },
  { id: TxStatus.FAILED, label: 'Failed' },
];

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  transactions,
  onSelectTransaction,
}) => {
  const [query, setQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TxStatus>('all');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (serviceFilter !== 'all' && tx.service !== serviceFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        tx.recipient.toLowerCase().includes(q) ||
        tx.reference.toLowerCase().includes(q) ||
        tx.providerLabel.toLowerCase().includes(q)
      );
    });
  }, [transactions, query, serviceFilter, statusFilter]);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 450);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Transaction History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tap any transaction to view, download, or report its receipt.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Search + Status */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search phone, meter, reference, or service..."
            className="w-full h-12 pl-10 pr-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | TxStatus)}
          aria-label="Filter by status"
          className="h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-600"
        >
          {STATUS_FILTERS.map((st) => (
            <option key={st.id} value={st.id}>
              {st.label}
            </option>
          ))}
        </select>
      </div>

      {/* Service Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {SERVICE_FILTERS.map((sf) => {
          const active = serviceFilter === sf.id;
          return (
            <button
              key={sf.id}
              type="button"
              onClick={() => setServiceFilter(sf.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#0B1F4B] dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {sf.label}
            </button>
          );
        })}
      </div>

      {/* Results List */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {refreshing ? (
          <TransactionSkeletonList count={5} />
        ) : filtered.length === 0 ? (
          <div className="py-12 px-5 text-center space-y-2.5">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No matching transactions
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try clearing your search or switching the service/status filter.
            </p>
            {(query || serviceFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setServiceFilter('all');
                  setStatusFilter('all');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-bold"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onSelect={onSelectTransaction} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
