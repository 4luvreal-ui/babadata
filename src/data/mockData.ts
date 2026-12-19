import {
  AdminStats,
  Beneficiary,
  CablePackage,
  CableProviderId,
  DataPlan,
  DataPlanCategory,
  DiscoId,
  ElectricityDisco,
  NetworkId,
  NotificationItem,
  ReferralRecord,
  ServiceType,
  Transaction,
  TxStatus,
  UserAccount,
} from '../types/vtu';
import { hashPin } from '../utils/format';
import { calculateSellingPrice, DEFAULT_MARGIN_PERCENT } from '../utils/pricing';

export const DEMO_SALT = 'bbd_salt_8492';
export const DEFAULT_DEMO_USER: UserAccount = {
  id: 'usr_chinedu_01',
  fullName: 'Chinedu Okafor',
  phone: '08031234567',
  email: 'chinedu.okafor@example.ng',
  pinHash: hashPin('1234', DEMO_SALT),
  pinSalt: DEMO_SALT,
  biometricEnabled: true,
  virtualAccountNumber: '8291047562',
  virtualBankName: 'Wema Bank',
  virtualAccountName: 'Babadata / Chinedu Okafor',
  virtualAccounts: [
    {
      id: 'va-wema',
      bankName: 'Wema Bank',
      bankSlug: 'wema-bank',
      accountNumber: '8291047562',
      accountName: 'Babadata / Chinedu Okafor',
      verified: true,
      isPrimary: true,
      feeLabel: '₦0 fee · Instant credit',
      source: 'sandbox',
    },
    {
      id: 'va-moniepoint',
      bankName: 'Moniepoint MFB',
      bankSlug: 'moniepoint-mfb',
      accountNumber: '5049182736',
      accountName: 'Babadata / Chinedu Okafor',
      verified: true,
      feeLabel: '₦0 fee · Instant credit',
      source: 'sandbox',
    },
    {
      id: 'va-palmpay',
      bankName: 'PalmPay',
      bankSlug: 'palmpay',
      accountNumber: '9084726153',
      accountName: 'Babadata / Chinedu Okafor',
      verified: true,
      feeLabel: '₦0 fee · Instant credit',
      source: 'sandbox',
    },
  ],
  referralCode: 'BABA-CHI24',
  referralBonus: 1500,
  notifyTransactions: true,
  notifyPromos: true,
  isAdmin: true,
};

export const INITIAL_WALLET_BALANCE = 24750;

export const INITIAL_DATA_PLANS: DataPlan[] = [
  // MTN
  { id: 'mtn-sme-500mb', network: NetworkId.MTN, category: DataPlanCategory.SME, size: '500MB', validity: '30 Days', resellerPrice: 128, sellingPrice: calculateSellingPrice(128, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 501 },
  { id: 'mtn-sme-1gb', network: NetworkId.MTN, category: DataPlanCategory.SME, size: '1GB', validity: '30 Days', resellerPrice: 255, sellingPrice: calculateSellingPrice(255, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 502 },
  { id: 'mtn-sme-2gb', network: NetworkId.MTN, category: DataPlanCategory.SME, size: '2GB', validity: '30 Days', resellerPrice: 510, sellingPrice: calculateSellingPrice(510, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 503 },
  { id: 'mtn-sme-3gb', network: NetworkId.MTN, category: DataPlanCategory.SME, size: '3GB', validity: '30 Days', resellerPrice: 765, sellingPrice: calculateSellingPrice(765, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 504 },
  { id: 'mtn-sme-5gb', network: NetworkId.MTN, category: DataPlanCategory.SME, size: '5GB', validity: '30 Days', resellerPrice: 1275, sellingPrice: calculateSellingPrice(1275, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 505 },
  { id: 'mtn-corp-1gb', network: NetworkId.MTN, category: DataPlanCategory.CORPORATE, size: '1GB', validity: '30 Days', resellerPrice: 268, sellingPrice: calculateSellingPrice(268, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 506 },
  { id: 'mtn-corp-10gb', network: NetworkId.MTN, category: DataPlanCategory.CORPORATE, size: '10GB', validity: '30 Days', resellerPrice: 2640, sellingPrice: calculateSellingPrice(2640, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 507 },
  { id: 'mtn-daily-1gb', network: NetworkId.MTN, category: DataPlanCategory.DAILY, size: '1GB', validity: '1 Day', resellerPrice: 320, sellingPrice: calculateSellingPrice(320, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 508 },
  { id: 'mtn-weekly-2gb', network: NetworkId.MTN, category: DataPlanCategory.WEEKLY, size: '2.5GB', validity: '7 Days', resellerPrice: 830, sellingPrice: calculateSellingPrice(830, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 509 },
  { id: 'mtn-monthly-12gb', network: NetworkId.MTN, category: DataPlanCategory.MONTHLY, size: '12GB', validity: '30 Days', resellerPrice: 3350, sellingPrice: calculateSellingPrice(3350, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 510 },
  { id: 'mtn-gift-1.5gb', network: NetworkId.MTN, category: DataPlanCategory.GIFTING, size: '1.5GB', validity: '30 Days', resellerPrice: 980, sellingPrice: calculateSellingPrice(980, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 511 },

  // Airtel
  { id: 'air-corp-500mb', network: NetworkId.AIRTEL, category: DataPlanCategory.CORPORATE, size: '500MB', validity: '30 Days', resellerPrice: 138, sellingPrice: calculateSellingPrice(138, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 520 },
  { id: 'air-corp-1gb', network: NetworkId.AIRTEL, category: DataPlanCategory.CORPORATE, size: '1GB', validity: '30 Days', resellerPrice: 262, sellingPrice: calculateSellingPrice(262, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 521 },
  { id: 'air-corp-2gb', network: NetworkId.AIRTEL, category: DataPlanCategory.CORPORATE, size: '2GB', validity: '30 Days', resellerPrice: 525, sellingPrice: calculateSellingPrice(525, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 522 },
  { id: 'air-corp-5gb', network: NetworkId.AIRTEL, category: DataPlanCategory.CORPORATE, size: '5GB', validity: '30 Days', resellerPrice: 1310, sellingPrice: calculateSellingPrice(1310, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 523 },
  { id: 'air-gift-1.5gb', network: NetworkId.AIRTEL, category: DataPlanCategory.GIFTING, size: '1.5GB', validity: '30 Days', resellerPrice: 1015, sellingPrice: calculateSellingPrice(1015, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 524 },
  { id: 'air-daily-750mb', network: NetworkId.AIRTEL, category: DataPlanCategory.DAILY, size: '750MB', validity: '1 Day', resellerPrice: 275, sellingPrice: calculateSellingPrice(275, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 525 },
  { id: 'air-weekly-3gb', network: NetworkId.AIRTEL, category: DataPlanCategory.WEEKLY, size: '3GB', validity: '7 Days', resellerPrice: 920, sellingPrice: calculateSellingPrice(920, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 526 },
  { id: 'air-monthly-10gb', network: NetworkId.AIRTEL, category: DataPlanCategory.MONTHLY, size: '10GB', validity: '30 Days', resellerPrice: 2780, sellingPrice: calculateSellingPrice(2780, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 527 },

  // Glo
  { id: 'glo-corp-500mb', network: NetworkId.GLO, category: DataPlanCategory.CORPORATE, size: '500MB', validity: '30 Days', resellerPrice: 122, sellingPrice: calculateSellingPrice(122, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 540 },
  { id: 'glo-corp-1gb', network: NetworkId.GLO, category: DataPlanCategory.CORPORATE, size: '1GB', validity: '30 Days', resellerPrice: 238, sellingPrice: calculateSellingPrice(238, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 541 },
  { id: 'glo-corp-2gb', network: NetworkId.GLO, category: DataPlanCategory.CORPORATE, size: '2GB', validity: '30 Days', resellerPrice: 476, sellingPrice: calculateSellingPrice(476, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 542 },
  { id: 'glo-gift-3.9gb', network: NetworkId.GLO, category: DataPlanCategory.GIFTING, size: '3.9GB', validity: '30 Days', resellerPrice: 910, sellingPrice: calculateSellingPrice(910, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 543 },
  { id: 'glo-daily-1gb', network: NetworkId.GLO, category: DataPlanCategory.DAILY, size: '1GB', validity: '1 Day', resellerPrice: 272, sellingPrice: calculateSellingPrice(272, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 544 },
  { id: 'glo-weekly-7gb', network: NetworkId.GLO, category: DataPlanCategory.WEEKLY, size: '7GB', validity: '7 Days', resellerPrice: 1380, sellingPrice: calculateSellingPrice(1380, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 545 },
  { id: 'glo-monthly-10gb', network: NetworkId.GLO, category: DataPlanCategory.MONTHLY, size: '10GB', validity: '30 Days', resellerPrice: 2450, sellingPrice: calculateSellingPrice(2450, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 546 },

  // 9mobile
  { id: '9mob-sme-500mb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.SME, size: '500MB', validity: '30 Days', resellerPrice: 112, sellingPrice: calculateSellingPrice(112, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 560 },
  { id: '9mob-sme-1gb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.SME, size: '1GB', validity: '30 Days', resellerPrice: 190, sellingPrice: calculateSellingPrice(190, DEFAULT_MARGIN_PERCENT), active: true, popular: true, providerPlanId: 561 },
  { id: '9mob-sme-2gb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.SME, size: '2GB', validity: '30 Days', resellerPrice: 380, sellingPrice: calculateSellingPrice(380, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 562 },
  { id: '9mob-corp-5gb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.CORPORATE, size: '5GB', validity: '30 Days', resellerPrice: 960, sellingPrice: calculateSellingPrice(960, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 563 },
  { id: '9mob-daily-650mb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.DAILY, size: '650MB', validity: '1 Day', resellerPrice: 180, sellingPrice: calculateSellingPrice(180, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 564 },
  { id: '9mob-monthly-11gb', network: NetworkId.NINE_MOBILE, category: DataPlanCategory.MONTHLY, size: '11GB', validity: '30 Days', resellerPrice: 2150, sellingPrice: calculateSellingPrice(2150, DEFAULT_MARGIN_PERCENT), active: true, providerPlanId: 565 },
];

export const CABLE_PACKAGES: CablePackage[] = [
  { id: 'dstv-padi', provider: CableProviderId.DSTV, name: 'DStv Padi', duration: '1 Month', sellingPrice: 3600, resellerPrice: 3490 },
  { id: 'dstv-yanga', provider: CableProviderId.DSTV, name: 'DStv Yanga', duration: '1 Month', sellingPrice: 5100, resellerPrice: 4950 },
  { id: 'dstv-confam', provider: CableProviderId.DSTV, name: 'DStv Confam', duration: '1 Month', sellingPrice: 9300, resellerPrice: 9020 },
  { id: 'dstv-compact', provider: CableProviderId.DSTV, name: 'DStv Compact', duration: '1 Month', sellingPrice: 15700, resellerPrice: 15250 },
  { id: 'dstv-compact-plus', provider: CableProviderId.DSTV, name: 'DStv Compact Plus', duration: '1 Month', sellingPrice: 25000, resellerPrice: 24300 },
  { id: 'dstv-premium', provider: CableProviderId.DSTV, name: 'DStv Premium', duration: '1 Month', sellingPrice: 37000, resellerPrice: 35900 },

  { id: 'gotv-smallie', provider: CableProviderId.GOTV, name: 'GOtv Smallie', duration: '1 Month', sellingPrice: 1575, resellerPrice: 1520 },
  { id: 'gotv-jinja', provider: CableProviderId.GOTV, name: 'GOtv Jinja', duration: '1 Month', sellingPrice: 3300, resellerPrice: 3190 },
  { id: 'gotv-jolli', provider: CableProviderId.GOTV, name: 'GOtv Jolli', duration: '1 Month', sellingPrice: 4850, resellerPrice: 4700 },
  { id: 'gotv-max', provider: CableProviderId.GOTV, name: 'GOtv Max', duration: '1 Month', sellingPrice: 7200, resellerPrice: 6980 },
  { id: 'gotv-supa', provider: CableProviderId.GOTV, name: 'GOtv Supa', duration: '1 Month', sellingPrice: 9600, resellerPrice: 9300 },

  { id: 'star-nova', provider: CableProviderId.STARTIMES, name: 'StarTimes Nova', duration: '1 Month', sellingPrice: 1700, resellerPrice: 1620 },
  { id: 'star-basic', provider: CableProviderId.STARTIMES, name: 'StarTimes Basic', duration: '1 Month', sellingPrice: 3300, resellerPrice: 3150 },
  { id: 'star-smart', provider: CableProviderId.STARTIMES, name: 'StarTimes Smart', duration: '1 Month', sellingPrice: 4200, resellerPrice: 4030 },
  { id: 'star-classic', provider: CableProviderId.STARTIMES, name: 'StarTimes Classic', duration: '1 Month', sellingPrice: 5000, resellerPrice: 4800 },
  { id: 'star-super', provider: CableProviderId.STARTIMES, name: 'StarTimes Super', duration: '1 Month', sellingPrice: 8200, resellerPrice: 7890 },
];

export const ELECTRICITY_DISCOS: ElectricityDisco[] = [
  { id: DiscoId.IKEDC, shortName: 'IKEDC', fullName: 'Ikeja Electric', region: 'Lagos Mainland / Ikeja' },
  { id: DiscoId.EKEDC, shortName: 'EKEDC', fullName: 'Eko Electric', region: 'Lagos Island / Lekki / VI' },
  { id: DiscoId.AEDC, shortName: 'AEDC', fullName: 'Abuja Electricity', region: 'FCT / Niger / Nasarawa / Kogi' },
  { id: DiscoId.IBEDC, shortName: 'IBEDC', fullName: 'Ibadan Electricity', region: 'Oyo / Ogun / Osun / Kwara' },
  { id: DiscoId.EEDC, shortName: 'EEDC', fullName: 'Enugu Electricity', region: 'South-East States' },
  { id: DiscoId.PHED, shortName: 'PHED', fullName: 'Port Harcourt Electric', region: 'Rivers / Bayelsa / Akwa Ibom / Cross River' },
  { id: DiscoId.KEDCO, shortName: 'KEDCO', fullName: 'Kano Electricity', region: 'Kano / Katsina / Jigawa' },
];

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

export const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx_1001',
    reference: 'BBD-261216-94K2P',
    service: ServiceType.DATA,
    title: 'MTN 2GB SME Data',
    subtitle: '0803 123 4567 · 30 Days',
    recipient: '08031234567',
    providerLabel: 'MTN SME',
    network: NetworkId.MTN,
    amount: 560,
    costPrice: 510,
    fee: 0,
    status: TxStatus.SUCCESS,
    createdAt: minsAgo(38),
    balanceBefore: 25310,
    balanceAfter: 24750,
    paymentMethod: 'Babadata Wallet',
  },
  {
    id: 'tx_1002',
    reference: 'BBD-261216-77M8Q',
    service: ServiceType.ELECTRICITY,
    title: 'IKEDC Prepaid Token',
    subtitle: '45092817263 · 72.4 kWh',
    recipient: '45092817263',
    providerLabel: 'Ikeja Electric (Prepaid)',
    amount: 5000,
    costPrice: 4920,
    fee: 0,
    status: TxStatus.SUCCESS,
    createdAt: hoursAgo(4),
    balanceBefore: 30310,
    balanceAfter: 25310,
    token: '4829-1039-8472-5510-9284',
    units: '72.4 kWh',
    customerName: 'OKAFOR CHINEDU E.',
    paymentMethod: 'Babadata Wallet',
  },
  {
    id: 'tx_1003',
    reference: 'BBD-261216-31R4N',
    service: ServiceType.CABLE,
    title: 'DStv Confam Renewal',
    subtitle: '7029481023 · ADEYEMI OLUWASEUN',
    recipient: '7029481023',
    providerLabel: 'DStv',
    amount: 9300,
    costPrice: 9020,
    fee: 0,
    status: TxStatus.PENDING,
    createdAt: hoursAgo(6),
    balanceBefore: 39610,
    balanceAfter: 30310,
    customerName: 'ADEYEMI OLUWASEUN',
    paymentMethod: 'Babadata Wallet',
  },
  {
    id: 'tx_1004',
    reference: 'BBD-261215-52W1Z',
    service: ServiceType.WALLET_FUND,
    title: 'Wallet Top-Up (Wema Bank)',
    subtitle: 'Transfer to 8291047562',
    recipient: '8291047562',
    providerLabel: 'Wema Bank Virtual Account',
    amount: 20000,
    costPrice: 20000,
    fee: 0,
    status: TxStatus.SUCCESS,
    createdAt: hoursAgo(18),
    balanceBefore: 19610,
    balanceAfter: 39610,
    paymentMethod: 'Bank Transfer',
  },
  {
    id: 'tx_1005',
    reference: 'BBD-261215-19C6X',
    service: ServiceType.AIRTIME,
    title: 'Airtel Airtime Top-Up',
    subtitle: '0802 998 4412',
    recipient: '08029984412',
    providerLabel: 'Airtel VTU',
    network: NetworkId.AIRTEL,
    amount: 1000,
    costPrice: 978,
    fee: 0,
    status: TxStatus.FAILED,
    createdAt: hoursAgo(26),
    balanceBefore: 20610,
    balanceAfter: 20610,
    autoRefunded: true,
    refundReason: 'Airtel network gateway timeout — ₦1,000 was automatically refunded to your wallet.',
    paymentMethod: 'Babadata Wallet',
  },
  {
    id: 'tx_1006',
    reference: 'BBD-261214-88V3T',
    service: ServiceType.DATA,
    title: 'Glo 1GB Corporate Data',
    subtitle: '0805 441 7720 · 30 Days',
    recipient: '08054417720',
    providerLabel: 'Glo Corporate',
    network: NetworkId.GLO,
    amount: 265,
    costPrice: 238,
    fee: 0,
    status: TxStatus.SUCCESS,
    createdAt: hoursAgo(42),
    balanceBefore: 20875,
    balanceAfter: 20610,
    paymentMethod: 'Babadata Wallet',
  },
];

export const INITIAL_BENEFICIARIES: Beneficiary[] = [
  { id: 'ben_1', label: 'My MTN Line', type: 'phone', value: '08031234567', provider: 'mtn', lastUsedAt: minsAgo(38) },
  { id: 'ben_2', label: 'Adaeze (Sister)', type: 'phone', value: '08029984412', provider: 'airtel', lastUsedAt: hoursAgo(26) },
  { id: 'ben_3', label: 'Tunde Office Glo', type: 'phone', value: '08054417720', provider: 'glo', lastUsedAt: hoursAgo(42) },
  { id: 'ben_4', label: 'Lekki Home Meter', type: 'meter', value: '45092817263', provider: 'ikedc', lastUsedAt: hoursAgo(4) },
  { id: 'ben_5', label: 'Living Room DStv', type: 'smartcard', value: '7029481023', provider: 'dstv', lastUsedAt: hoursAgo(6) },
];

export const SAMPLE_CONTACTS = [
  { name: 'Chinedu (Self)', phone: '08031234567' },
  { name: 'Adaeze Okafor', phone: '08029984412' },
  { name: 'Tunde Bakare', phone: '08054417720' },
  { name: 'Zainab Bello', phone: '08093341120' },
  { name: 'Emeka Nwosu', phone: '08137752291' },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'not_1',
    title: 'MTN 2GB Data Delivered',
    message: 'Your 2GB SME data bundle to 0803 123 4567 succeeded for ₦560.',
    type: 'transaction',
    createdAt: minsAgo(38),
    read: false,
    txId: 'tx_1001',
  },
  {
    id: 'not_2',
    title: 'DStv Confam is Pending',
    message: 'Smartcard 7029481023 is awaiting MultiChoice confirmation. Tap to check status.',
    type: 'transaction',
    createdAt: hoursAgo(6),
    read: false,
    txId: 'tx_1003',
  },
  {
    id: 'not_3',
    title: '₦1,000 Auto-Refund Completed',
    message: 'Failed Airtel airtime to 0802 998 4412 was automatically refunded to your wallet.',
    type: 'transaction',
    createdAt: hoursAgo(26),
    read: true,
    txId: 'tx_1005',
  },
  {
    id: 'not_4',
    title: 'Weekend MTN SME Drop — ₦280/GB',
    message: 'Enjoy 30-day MTN SME 1GB at ₦280 and instant zero-fee delivery all week.',
    type: 'promo',
    createdAt: hoursAgo(48),
    read: true,
  },
];

export const INITIAL_REFERRALS: ReferralRecord[] = [
  { id: 'ref_1', name: 'Aisha Mohammed', joinedAt: hoursAgo(72), status: 'Active', reward: 500 },
  { id: 'ref_2', name: 'Kelechi Eze', joinedAt: hoursAgo(120), status: 'Active', reward: 500 },
  { id: 'ref_3', name: 'Ibrahim Musa', joinedAt: hoursAgo(210), status: 'Active', reward: 500 },
  { id: 'ref_4', name: 'Funke Adewale', joinedAt: hoursAgo(12), status: 'Pending', reward: 500 },
];

export const FAQ_ITEMS = [
  {
    q: 'What does "Pending" status mean on a transaction?',
    a: 'Pending means Babadata has sent your request to the telco or utility provider, but final delivery has not been confirmed yet. Never assume a pending order succeeded—tap "Check status" on the receipt to requery the provider.',
  },
  {
    q: 'What happens if my purchase fails after money leaves my wallet?',
    a: 'Failed transactions are automatically refunded straight back to your Babadata wallet within seconds. Your receipt clearly shows the auto-refund amount and updated balance.',
  },
  {
    q: 'How fast do bank transfers credit my Babadata wallet?',
    a: 'Bank transfers to any of your Verified Virtual Accounts automatically credit your full transfer amount within seconds, with zero deposit fees.',
  },
  {
    q: 'Does Babadata store my debit card or transaction PIN?',
    a: 'No. Babadata never stores card numbers, CVVs, or plain-text PINs. Your 4-digit PIN is cryptographically hashed and verified locally before any wallet debit.',
  },
  {
    q: 'How do I check my MTN SME or Airtel Corporate data balance?',
    a: 'Dial *323# on MTN, Airtel, Glo, or 9mobile to view your active data bundle balance and expiry date.',
  },
];

export const BASE_ADMIN_METRICS: AdminStats = {
  totalUsers: 1284,
  totalWalletFunding: 4820500,
  totalSales: 3915400,
  totalProfit: 312850,
  failedCount: 14,
};
