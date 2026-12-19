import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Grid2x2,
  Home,
  Loader2,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  createBeneficiaryDoc,
  createNotificationDoc,
  deleteBeneficiaryDoc,
  fetchDataPlansFromFirestore,
  fetchUserBeneficiaries,
  fetchUserNotifications,
  fetchUserTransactions,
  loadOrCreateUserProfile,
  markNotificationReadDoc,
  recordTransactionWithWalletUpdate,
  resolvePendingTransactionInFirestore,
  seedAllInitialDataPlans,
  seedOrUpsertDataPlan,
  submitTransactionIssueTicket,
  updateUserProfileFields,
} from './services/firestoreService';
import {
  acknowledgeSettledVirtualDeposits,
  fetchSettledVirtualDeposits,
  fetchUserVirtualAccounts,
} from './services/vtuApi';
import {
  ActiveRoute,
  Beneficiary,
  DataPlan,
  MainTab,
  NotificationItem,
  ReferralRecord,
  ServiceType,
  Transaction,
  TxStatus,
  UserAccount,
  VirtualDepositEvent,
} from './types/vtu';
import {
  DEFAULT_DEMO_USER,
  INITIAL_DATA_PLANS,
  INITIAL_REFERRALS,
} from './data/mockData';
import { OnboardingAuth } from './components/onboarding/OnboardingAuth';
import { HomeScreen } from './components/home/HomeScreen';
import { ServicesHub } from './components/services/ServicesHub';
import { BuyAirtimeScreen } from './components/services/BuyAirtimeScreen';
import { BuyDataScreen } from './components/services/BuyDataScreen';
import { CableTvScreen } from './components/services/CableTvScreen';
import { ElectricityScreen } from './components/services/ElectricityScreen';
import { OtherServicesScreen } from './components/services/OtherServicesScreen';
import { FundWalletScreen } from './components/wallet/FundWalletScreen';
import { HistoryScreen } from './components/history/HistoryScreen';
import { ReceiptModal } from './components/receipt/ReceiptModal';
import { ProfileScreen } from './components/profile/ProfileScreen';
import { BeneficiariesScreen } from './components/profile/BeneficiariesScreen';
import { ReferralScreen } from './components/profile/ReferralScreen';
import { NotificationsScreen } from './components/profile/NotificationsScreen';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { formatNaira, generateReference } from './utils/format';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Babadata ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#070D19] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Something went wrong
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-2xl bg-blue-600 text-white text-sm font-bold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BabadataAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [user, setUser] = useState<UserAccount>(DEFAULT_DEMO_USER);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [dataPlans, setDataPlans] = useState<DataPlan[]>(INITIAL_DATA_PLANS);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [referrals] = useState<ReferralRecord[]>(INITIAL_REFERRALS);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('babadata_dark') === '1';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<ActiveRoute>({ view: 'tab', tab: 'home' });
  const [activeReceipt, setActiveReceipt] = useState<Transaction | null>(null);
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const creditedDepositRefs = useRef<Set<string>>(new Set());

  const isOffline = browserOffline || simulateOffline;

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('babadata_dark', darkMode ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  // Listen to browser online/offline events
  useEffect(() => {
    const onOnline = () => setBrowserOffline(false);
    const onOffline = () => setBrowserOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const applySettledDeposits = useCallback(
    async (
      deposits: VirtualDepositEvent[],
      currentUid: string,
      startingBalance: number,
      existingTxs: Transaction[],
      notifyEnabled: boolean
    ): Promise<Transaction[]> => {
      const fresh = deposits.filter(
        (d) =>
          d.amount > 0 &&
          !creditedDepositRefs.current.has(d.reference) &&
          !existingTxs.some((t) => t.reference === d.reference)
      );
      if (fresh.length === 0) return [];

      let runningBalance = startingBalance;
      const createdTxs: Transaction[] = [];
      const ackRefs: string[] = [];

      for (const dep of fresh) {
        creditedDepositRefs.current.add(dep.reference);
        const before = runningBalance;
        const after = runningBalance + dep.amount;
        runningBalance = after;

        const tx: Transaction = {
          id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          reference: dep.reference.slice(0, 48),
          service: ServiceType.WALLET_FUND,
          title: `Wallet Top-Up (${dep.bankName})`,
          subtitle: `Transfer to ${dep.accountNumber} · Credited automatically`,
          recipient: dep.accountNumber,
          providerLabel: `${dep.bankName} Virtual Account`,
          amount: dep.amount,
          costPrice: dep.amount,
          fee: 0,
          status: TxStatus.SUCCESS,
          createdAt: dep.settledAt || new Date().toISOString(),
          balanceBefore: before,
          balanceAfter: after,
          customerName: dep.senderName,
          paymentMethod: 'Bank Transfer',
        };

        await recordTransactionWithWalletUpdate(currentUid, tx, after, true);
        createdTxs.push(tx);
        ackRefs.push(dep.reference);

        if (notifyEnabled) {
          const notif = await createNotificationDoc(currentUid, {
            title: `${formatNaira(dep.amount)} Credited to Wallet`,
            message: `Bank transfer via ${dep.bankName} (${dep.accountNumber}) credited automatically · Ref ${dep.reference}`,
            type: 'transaction',
            read: false,
            txId: tx.id,
          });
          setNotifications((prev) => [notif, ...prev]);
        }
      }

      setWalletBalance(runningBalance);
      setTransactions((prev) => [...createdTxs, ...prev]);
      void acknowledgeSettledVirtualDeposits(ackRefs);
      return createdTxs;
    },
    []
  );

  // Auth Readiness Gate & Firestore Workspace Hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setFbUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setTransactions([]);
        setBeneficiaries([]);
        setNotifications([]);
        setWalletBalance(0);
        return;
      }

      setLoadingWorkspace(true);
      try {
        const profile = (await loadOrCreateUserProfile(nextUser)) as UserAccount & {
          walletBalance?: number;
        };
        const initialBalance = typeof profile.walletBalance === 'number' ? profile.walletBalance : 0;
        setUser(profile);
        setWalletBalance(initialBalance);

        const [txs, bens, notifs, plans, vaRes, settledDeposits] = await Promise.all([
          fetchUserTransactions(nextUser.uid),
          fetchUserBeneficiaries(nextUser.uid),
          fetchUserNotifications(nextUser.uid),
          fetchDataPlansFromFirestore(profile.isAdmin),
          fetchUserVirtualAccounts({
            fullName: profile.fullName,
            phone: profile.phone,
          }).catch(() => ({ accounts: [], liveReady: false })),
          fetchSettledVirtualDeposits().catch(() => []),
        ]);

        if (vaRes.liveReady && vaRes.accounts.length > 0) {
          setUser((curr) => ({
            ...curr,
            virtualAccounts: vaRes.accounts,
            virtualAccountNumber: vaRes.accounts[0].accountNumber,
            virtualBankName: vaRes.accounts[0].bankName,
            virtualAccountName: vaRes.accounts[0].accountName,
          }));
        } else {
          setUser((curr) => ({
            ...curr,
            virtualAccounts: [],
          }));
        }

        setTransactions(txs);
        setBeneficiaries(bens);
        setNotifications(notifs);
        setDataPlans(plans);

        if (settledDeposits.length > 0) {
          await applySettledDeposits(
            settledDeposits,
            nextUser.uid,
            initialBalance,
            txs,
            profile.notifyTransactions
          );
        }
      } catch (err) {
        console.error('Failed to hydrate Babadata workspace:', err);
      } finally {
        setLoadingWorkspace(false);
      }
    });
    return unsubscribe;
  }, [applySettledDeposits]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const navigate = (nextRoute: ActiveRoute) => {
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTransactionCreated = async (tx: Transaction) => {
    if (!fbUser) return;
    const isDebit = tx.service !== ServiceType.WALLET_FUND && tx.status !== TxStatus.FAILED;
    const nextBalance = isDebit ? Math.max(0, walletBalance - tx.amount) : walletBalance;

    setTransactions((prev) => [tx, ...prev]);
    if (isDebit) {
      setWalletBalance(nextBalance);
    }

    await recordTransactionWithWalletUpdate(fbUser.uid, tx, nextBalance, false);

    if (user.notifyTransactions) {
      const notif = await createNotificationDoc(fbUser.uid, {
        title:
          tx.status === TxStatus.SUCCESS
            ? `${tx.title} Successful`
            : tx.status === TxStatus.PENDING
              ? `${tx.title} Pending`
              : `${tx.title} Failed`,
        message:
          tx.status === TxStatus.FAILED
            ? tx.refundReason || `₦${tx.amount.toLocaleString()} not deducted.`
            : `${formatNaira(tx.amount)} · Ref ${tx.reference}`,
        type: 'transaction',
        read: false,
        txId: tx.id,
      });
      setNotifications((prev) => [notif, ...prev]);
    }

    if (tx.service !== ServiceType.WALLET_FUND) {
      setActiveReceipt(tx);
    }
  };

  const handleTransactionUpdated = async (updatedTx: Transaction, balanceDelta: number) => {
    if (!fbUser) return;
    const nextBalance = Math.max(0, walletBalance + balanceDelta);
    setTransactions((prev) => prev.map((t) => (t.id === updatedTx.id ? updatedTx : t)));
    if (balanceDelta !== 0) {
      setWalletBalance(nextBalance);
    }
    setActiveReceipt((curr) => (curr && curr.id === updatedTx.id ? updatedTx : curr));

    await resolvePendingTransactionInFirestore(fbUser.uid, updatedTx, nextBalance, balanceDelta);
  };

  const handleReportSubmitted = async (txId: string, note: string) => {
    if (!fbUser) return;
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return;
    await submitTransactionIssueTicket(fbUser.uid, tx, note);
    setTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, issueReported: true } : t))
    );
    setActiveReceipt((curr) => (curr && curr.id === txId ? { ...curr, issueReported: true } : curr));
  };

  const handleSaveBeneficiary = async (ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>) => {
    if (!fbUser) return;
    const exists = beneficiaries.some((b) => b.value === ben.value && b.type === ben.type);
    if (exists) return;
    const created = await createBeneficiaryDoc(fbUser.uid, ben);
    setBeneficiaries((prev) => [created, ...prev]);
  };

  const handleDeleteBeneficiary = async (benId: string) => {
    if (!fbUser) return;
    setBeneficiaries((prev) => prev.filter((b) => b.id !== benId));
    await deleteBeneficiaryDoc(fbUser.uid, benId);
  };

  const handleUpdateProfile = async (updated: UserAccount) => {
    if (!fbUser) return;
    const syncedAccounts = updated.virtualAccounts?.map((acct) =>
      acct.source === 'sandbox' ? { ...acct, accountName: updated.virtualAccountName } : acct
    );
    setUser({ ...updated, virtualAccounts: syncedAccounts });
    await updateUserProfileFields(fbUser.uid, {
      fullName: updated.fullName,
      phone: updated.phone,
      biometricEnabled: updated.biometricEnabled,
      notifyTransactions: updated.notifyTransactions,
      notifyPromos: updated.notifyPromos,
      pinHash: updated.pinHash,
      pinSalt: updated.pinSalt,
      virtualAccountName: updated.virtualAccountName,
    });
  };

  const handleClaimReferralBonus = async () => {
    if (!fbUser || user.referralBonus < 500) return;
    const bonus = user.referralBonus;
    const nextBalance = walletBalance + bonus;
    const tx: Transaction = {
      id: `tx_${Date.now()}`,
      reference: generateReference('REF'),
      service: ServiceType.WALLET_FUND,
      title: 'Referral Bonus Claim',
      subtitle: `Code ${user.referralCode}`,
      recipient: user.phone || user.email,
      providerLabel: 'Babadata Rewards',
      amount: bonus,
      costPrice: bonus,
      fee: 0,
      status: TxStatus.SUCCESS,
      createdAt: new Date().toISOString(),
      balanceBefore: walletBalance,
      balanceAfter: nextBalance,
      paymentMethod: 'Babadata Wallet',
    };

    try {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        walletBalance: nextBalance,
        referralBonus: 0,
        updatedAt: serverTimestamp(),
      });
      await recordTransactionWithWalletUpdate(fbUser.uid, tx, nextBalance, false);
      setWalletBalance(nextBalance);
      setUser((u) => ({ ...u, referralBonus: 0 }));
      setTransactions((prev) => [tx, ...prev]);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
    }
  };

  const handleAdminResolvePending = async (tx: Transaction, outcome: 'success' | 'failed') => {
    if (outcome === 'success') {
      const delta = tx.service === ServiceType.WALLET_FUND ? tx.amount : 0;
      await handleTransactionUpdated(
        {
          ...tx,
          status: TxStatus.SUCCESS,
          balanceAfter: delta ? walletBalance + delta : tx.balanceAfter,
        },
        delta
      );
    } else {
      const refundDelta = tx.service !== ServiceType.WALLET_FUND ? tx.amount : 0;
      await handleTransactionUpdated(
        {
          ...tx,
          status: TxStatus.FAILED,
          autoRefunded: refundDelta > 0,
          refundReason:
            refundDelta > 0
              ? `Order failed by provider — ${formatNaira(tx.amount)} automatically refunded.`
              : 'Funding attempt failed settlement.',
          balanceAfter: walletBalance + refundDelta,
        },
        refundDelta
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#070D19] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!fbUser) {
    return <OnboardingAuth authLoading={!authReady} />;
  }

  const activeMainTab: MainTab =
    route.view === 'tab'
      ? route.tab
      : route.view === 'fund-wallet'
        ? 'home'
        : route.view === 'airtime' ||
            route.view === 'data' ||
            route.view === 'cable' ||
            route.view === 'electricity' ||
            route.view === 'education'
          ? 'services'
          : 'profile';

  const navItems: Array<{ id: MainTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'services', label: 'Services', icon: Grid2x2 },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#070D19] text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-5 justify-between z-30">
        <div className="space-y-7">
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => navigate({ view: 'tab', tab: 'home' })}
              className="text-xl font-extrabold tracking-tight text-[#0B1F4B] dark:text-white"
            >
              Babadata
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route.view !== 'admin' && activeMainTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate({ view: 'tab', tab: item.id })}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {user.isAdmin && (
              <button
                type="button"
                onClick={() => navigate({ view: 'admin' })}
                className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  route.view === 'admin'
                    ? 'bg-[#0B1F4B] dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-5 h-5" />
                <span>Admin Console</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate({ view: 'fund-wallet' })}
            className="w-full min-h-[46px] rounded-2xl bg-[#0B1F4B] dark:bg-blue-600 hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>Fund Wallet</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate({ view: 'tab', tab: 'home' })}
            className="md:hidden text-lg font-extrabold tracking-tight text-[#0B1F4B] dark:text-white whitespace-nowrap shrink-0"
          >
            Babadata
          </button>
          <span className="hidden md:inline text-sm font-semibold text-slate-500 dark:text-slate-400">
            Wallet:{' '}
            <strong className="text-slate-900 dark:text-white tabular-nums">
              {balanceHidden ? '₦••••••' : formatNaira(walletBalance, true)}
            </strong>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'notifications' })}
              aria-label="Open notifications"
              className="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Offline Banner */}
        {isOffline && (
          <div className="bg-red-600 text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                You are offline. Purchases and balance checks require an active mobile or Wi-Fi connection.
              </span>
            </div>
            {simulateOffline && (
              <button
                type="button"
                onClick={() => setSimulateOffline(false)}
                className="underline font-bold whitespace-nowrap shrink-0"
              >
                Go online
              </button>
            )}
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10">
          {route.view === 'tab' && route.tab === 'home' && (
            <HomeScreen
              user={user}
              balance={walletBalance}
              balanceHidden={balanceHidden}
              onToggleBalanceHidden={() => setBalanceHidden((h) => !h)}
              transactions={transactions}
              loadingRecent={loadingWorkspace}
              onNavigate={navigate}
              onSelectTransaction={setActiveReceipt}
            />
          )}

          {route.view === 'tab' && route.tab === 'services' && (
            <ServicesHub onNavigate={navigate} />
          )}

          {route.view === 'tab' && route.tab === 'history' && (
            <HistoryScreen
              transactions={transactions}
              onSelectTransaction={setActiveReceipt}
            />
          )}

          {route.view === 'tab' && route.tab === 'profile' && (
            <ProfileScreen
              user={user}
              darkMode={darkMode}
              simulateOffline={simulateOffline}
              unreadNotifications={unreadNotifications}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onToggleOfflineSimulation={() => setSimulateOffline((s) => !s)}
              onUpdateUser={handleUpdateProfile}
              onNavigate={navigate}
              onLogout={() => void signOut(auth)}
            />
          )}

          {route.view === 'airtime' && (
            <BuyAirtimeScreen
              user={user}
              walletBalance={walletBalance}
              transactions={transactions}
              beneficiaries={beneficiaries}
              isOffline={isOffline}
              prefillPhone={route.prefillPhone}
              prefillNetwork={route.prefillNetwork}
              onBack={() => navigate({ view: 'tab', tab: 'home' })}
              onSaveBeneficiary={handleSaveBeneficiary}
              onTransactionCreated={handleTransactionCreated}
            />
          )}

          {route.view === 'data' && (
            <BuyDataScreen
              user={user}
              walletBalance={walletBalance}
              dataPlans={dataPlans}
              transactions={transactions}
              beneficiaries={beneficiaries}
              isOffline={isOffline}
              prefillPhone={route.prefillPhone}
              prefillNetwork={route.prefillNetwork}
              onBack={() => navigate({ view: 'tab', tab: 'home' })}
              onTransactionCreated={handleTransactionCreated}
            />
          )}

          {route.view === 'cable' && (
            <CableTvScreen
              user={user}
              walletBalance={walletBalance}
              transactions={transactions}
              beneficiaries={beneficiaries}
              isOffline={isOffline}
              prefillSmartcard={route.prefillSmartcard}
              prefillProvider={route.prefillProvider}
              onBack={() => navigate({ view: 'tab', tab: 'services' })}
              onSaveBeneficiary={handleSaveBeneficiary}
              onTransactionCreated={handleTransactionCreated}
            />
          )}

          {route.view === 'electricity' && (
            <ElectricityScreen
              user={user}
              walletBalance={walletBalance}
              transactions={transactions}
              beneficiaries={beneficiaries}
              isOffline={isOffline}
              prefillMeter={route.prefillMeter}
              prefillDisco={route.prefillDisco}
              onBack={() => navigate({ view: 'tab', tab: 'services' })}
              onSaveBeneficiary={handleSaveBeneficiary}
              onTransactionCreated={handleTransactionCreated}
            />
          )}

          {route.view === 'education' && (
            <OtherServicesScreen
              user={user}
              walletBalance={walletBalance}
              transactions={transactions}
              isOffline={isOffline}
              onBack={() => navigate({ view: 'tab', tab: 'services' })}
              onTransactionCreated={handleTransactionCreated}
            />
          )}

          {route.view === 'fund-wallet' && (
            <FundWalletScreen
              user={user}
              walletBalance={walletBalance}
              isOffline={isOffline}
              onBack={() => navigate({ view: 'tab', tab: 'home' })}
              onFundingInitiated={handleTransactionCreated}
              onTransactionUpdated={handleTransactionUpdated}
              onDepositsSettled={async (deposits) => {
                if (!fbUser) return [];
                return applySettledDeposits(
                  deposits,
                  fbUser.uid,
                  walletBalance,
                  transactions,
                  user.notifyTransactions
                );
              }}
              onVirtualAccountsLoaded={(accounts, phoneUsed) => {
                setUser((curr) => ({
                  ...curr,
                  phone: phoneUsed && !curr.phone ? phoneUsed : curr.phone,
                  virtualAccounts: accounts,
                  virtualAccountNumber: accounts[0]?.accountNumber || curr.virtualAccountNumber,
                  virtualBankName: accounts[0]?.bankName || curr.virtualBankName,
                  virtualAccountName: accounts[0]?.accountName || curr.virtualAccountName,
                }));
                if (fbUser && phoneUsed && !user.phone) {
                  void updateUserProfileFields(fbUser.uid, { phone: phoneUsed });
                }
              }}
              onOpenReceipt={setActiveReceipt}
            />
          )}

          {route.view === 'beneficiaries' && (
            <BeneficiariesScreen
              beneficiaries={beneficiaries}
              onBack={() => navigate({ view: 'tab', tab: 'profile' })}
              onAdd={handleSaveBeneficiary}
              onDelete={handleDeleteBeneficiary}
              onUse={navigate}
            />
          )}

          {route.view === 'referral' && (
            <ReferralScreen
              user={user}
              referrals={referrals}
              onBack={() => navigate({ view: 'tab', tab: 'profile' })}
              onClaimBonus={handleClaimReferralBonus}
            />
          )}

          {route.view === 'notifications' && (
            <NotificationsScreen
              notifications={notifications}
              onBack={() => navigate({ view: 'tab', tab: 'home' })}
              onMarkAllRead={async () => {
                if (!fbUser) return;
                const unread = notifications.filter((n) => !n.read);
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                await Promise.all(
                  unread.map((n) => markNotificationReadDoc(fbUser.uid, n.id))
                );
              }}
              onSelectNotification={async (item) => {
                if (fbUser && !item.read) {
                  setNotifications((prev) =>
                    prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
                  );
                  void markNotificationReadDoc(fbUser.uid, item.id);
                }
                if (item.txId) {
                  const found = transactions.find((t) => t.id === item.txId);
                  if (found) setActiveReceipt(found);
                }
              }}
            />
          )}

          {route.view === 'admin' && (
            <AdminDashboard
              dataPlans={dataPlans}
              transactions={transactions}
              onBack={() => navigate({ view: 'tab', tab: 'profile' })}
              onUpdatePlan={async (updated) => {
                setDataPlans((prev) =>
                  prev.map((p) => (p.id === updated.id ? updated : p))
                );
                await seedOrUpsertDataPlan(updated);
              }}
              onAddPlan={async (newPlan) => {
                setDataPlans((prev) => [newPlan, ...prev]);
                await seedOrUpsertDataPlan(newPlan);
              }}
              onBulkSavePlans={async (updatedPlans) => {
                setDataPlans(updatedPlans);
                await seedAllInitialDataPlans(updatedPlans);
              }}
              onSeedCatalog={() => seedAllInitialDataPlans(dataPlans)}
              onResolvePending={handleAdminResolvePending}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route.view !== 'admin' && activeMainTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate({ view: 'tab', tab: item.id })}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Transaction Receipt Modal */}
      <ReceiptModal
        transaction={activeReceipt}
        walletBalance={walletBalance}
        isOffline={isOffline}
        onClose={() => setActiveReceipt(null)}
        onTransactionUpdated={handleTransactionUpdated}
        onReportSubmitted={handleReportSubmitted}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BabadataAppContent />
    </AppErrorBoundary>
  );
}
