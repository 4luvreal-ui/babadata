export enum NetworkId {
  MTN = 'mtn',
  AIRTEL = 'airtel',
  GLO = 'glo',
  NINE_MOBILE = '9mobile',
}

export enum ServiceType {
  AIRTIME = 'airtime',
  DATA = 'data',
  CABLE = 'cable',
  ELECTRICITY = 'electricity',
  BETTING = 'betting',
  EDUCATION = 'education',
  WALLET_FUND = 'wallet_fund',
}

export enum TxStatus {
  SUCCESS = 'success',
  PENDING = 'pending',
  FAILED = 'failed',
}

export enum DataPlanCategory {
  SME = 'SME',
  GIFTING = 'Gifting',
  CORPORATE = 'Corporate',
  DAILY = 'Daily',
  WEEKLY = 'Weekly',
  MONTHLY = 'Monthly',
}

export enum CableProviderId {
  DSTV = 'dstv',
  GOTV = 'gotv',
  STARTIMES = 'startimes',
}

export enum DiscoId {
  IKEDC = 'ikedc',
  EKEDC = 'ekedc',
  AEDC = 'aedc',
  IBEDC = 'ibedc',
  EEDC = 'eedc',
  PHED = 'phed',
  KEDCO = 'kedco',
}

export type MainTab = 'home' | 'services' | 'history' | 'profile';

export type ActiveRoute =
  | { view: 'tab'; tab: MainTab }
  | { view: 'airtime'; prefillPhone?: string; prefillNetwork?: NetworkId }
  | { view: 'data'; prefillPhone?: string; prefillNetwork?: NetworkId }
  | { view: 'cable'; prefillSmartcard?: string; prefillProvider?: CableProviderId }
  | { view: 'electricity'; prefillMeter?: string; prefillDisco?: DiscoId }
  | { view: 'education' }
  | { view: 'fund-wallet' }
  | { view: 'beneficiaries' }
  | { view: 'referral' }
  | { view: 'notifications' }
  | { view: 'admin' };

export interface DataPlan {
  id: string;
  network: NetworkId;
  category: DataPlanCategory;
  size: string;
  validity: string;
  sellingPrice: number;
  resellerPrice: number;
  active: boolean;
  popular?: boolean;
  providerPlanId?: number;
}

export interface CablePackage {
  id: string;
  provider: CableProviderId;
  name: string;
  duration: string;
  sellingPrice: number;
  resellerPrice: number;
}

export interface ElectricityDisco {
  id: DiscoId;
  shortName: string;
  fullName: string;
  region: string;
}

export interface Transaction {
  id: string;
  reference: string;
  service: ServiceType;
  title: string;
  subtitle: string;
  recipient: string;
  providerLabel: string;
  network?: NetworkId;
  amount: number;
  costPrice: number;
  fee: number;
  status: TxStatus;
  createdAt: string;
  balanceBefore: number;
  balanceAfter: number;
  autoRefunded?: boolean;
  refundReason?: string;
  token?: string;
  units?: string;
  eduPin?: string;
  eduSerial?: string;
  customerName?: string;
  paymentMethod: 'Babadata Wallet' | 'Bank Transfer' | 'Card Checkout';
  issueReported?: boolean;
}

export interface Beneficiary {
  id: string;
  label: string;
  type: 'phone' | 'smartcard' | 'meter';
  value: string;
  provider: string;
  lastUsedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'transaction' | 'promo' | 'security';
  createdAt: string;
  read: boolean;
  txId?: string;
}

export interface ReferralRecord {
  id: string;
  name: string;
  joinedAt: string;
  status: 'Active' | 'Pending';
  reward: number;
}

export interface VirtualBankAccount {
  id: string;
  bankName: string;
  bankSlug: string;
  accountNumber: string;
  accountName: string;
  verified: boolean;
  isPrimary?: boolean;
  feeLabel?: string;
  source?: 'paystack' | 'monnify' | 'meledata' | 'sandbox';
}

export interface VirtualAccountsResponse {
  accounts: VirtualBankAccount[];
  liveReady: boolean;
  requiresKyc?: boolean;
  providerMessage?: string;
  monnifyConfigured?: boolean;
  paystackConfigured?: boolean;
}

export interface VirtualDepositEvent {
  reference: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  senderName?: string;
  settledAt: string;
}

export interface UserAccount {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  virtualAccountNumber: string;
  virtualBankName: string;
  virtualAccountName: string;
  virtualAccounts?: VirtualBankAccount[];
  referralCode: string;
  referralBonus: number;
  notifyTransactions: boolean;
  notifyPromos: boolean;
  isAdmin: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalWalletFunding: number;
  totalSales: number;
  totalProfit: number;
  failedCount: number;
}
