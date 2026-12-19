import { auth } from '../firebase';
import {
  CablePackage,
  CableProviderId,
  DataPlan,
  DiscoId,
  NetworkId,
  ServiceType,
  Transaction,
  TxStatus,
  VirtualAccountsResponse,
  VirtualDepositEvent,
} from '../types/vtu';
import { getNetworkName } from '../utils/format';

function ensureOnline(isOffline: boolean) {
  if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    throw new Error('You appear to be offline. Reconnect to mobile data or Wi-Fi and try again.');
  }
}

async function authedPost<T>(url: string, body: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  let res: Response;
  try {
    const idToken = await user.getIdToken();
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Unable to reach the Babadata server. Please check your connection and try again.');
  }

  let data = {} as T & { error?: string };
  try {
    data = (await res.json()) as T & { error?: string };
  } catch {
    if (!res.ok) {
      throw new Error(`Server returned an unexpected response (${res.status}). Please try again.`);
    }
  }
  if (!res.ok) {
    throw new Error(data.error || 'Request failed. Please try again.');
  }
  return data;
}

const DEFAULT_PROVIDER_STATUS = {
  providerName: 'MeleData',
  meledataConfigured: false,
  meledataBaseUrl: 'https://api.meledata.ng/api/v1/developer',
  paystackConfigured: false,
  monnifyConfigured: false,
};

export async function fetchProviderStatus(): Promise<{
  providerName: string;
  meledataConfigured: boolean;
  meledataBaseUrl: string;
  paystackConfigured: boolean;
  monnifyConfigured: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    return DEFAULT_PROVIDER_STATUS;
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/vtu/provider-status', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return DEFAULT_PROVIDER_STATUS;
    }
    return (await res.json()) as typeof DEFAULT_PROVIDER_STATUS;
  } catch {
    return DEFAULT_PROVIDER_STATUS;
  }
}

export interface MeledataPlanItem {
  id: number | string;
  network?: string | number;
  plan?: string;
  name?: string;
  amount?: number | string;
  price?: number | string;
  validity?: string;
  type?: string;
}

export interface MeledataPlansResponse {
  plans: MeledataPlanItem[];
  walletBalance?: number | string | null;
  endpointUsed?: string;
  diagnostic?: string;
}

export async function fetchMeledataPlans(): Promise<MeledataPlansResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  let res: Response;
  try {
    const idToken = await user.getIdToken();
    res = await fetch('/api/vtu/meledata-plans', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch {
    throw new Error('Unable to reach the Babadata server to load MeleData plans.');
  }
  let payload:
    | MeledataPlanItem[]
    | (MeledataPlansResponse & { error?: string; data?: MeledataPlanItem[] });
  try {
    payload = (await res.json()) as
      | MeledataPlanItem[]
      | (MeledataPlansResponse & { error?: string; data?: MeledataPlanItem[] });
  } catch {
    throw new Error('Could not parse response from MeleData plans endpoint.');
  }
  if (!res.ok) {
    const errMsg = !Array.isArray(payload) ? payload.error : undefined;
    throw new Error(errMsg || 'Could not fetch plans from MeleData.');
  }
  if (Array.isArray(payload)) {
    return { plans: payload };
  }
  if (Array.isArray(payload.plans)) {
    return {
      plans: payload.plans,
      walletBalance: payload.walletBalance ?? null,
      endpointUsed: payload.endpointUsed,
      diagnostic: payload.diagnostic,
    };
  }
  if (Array.isArray(payload.data)) {
    return { plans: payload.data };
  }
  return { plans: [], diagnostic: payload.diagnostic };
}

export async function verifyCableSmartcard(
  provider: CableProviderId,
  smartcard: string,
  isOffline = false
): Promise<{ customerName: string; currentBouquet: string }> {
  ensureOnline(isOffline);
  const res = await authedPost<{ customerName: string; currentBouquet?: string }>(
    '/api/vtu/verify',
    {
      kind: 'cable',
      provider,
      accountNumber: smartcard,
    }
  );
  return {
    customerName: res.customerName,
    currentBouquet: res.currentBouquet || 'Active Bouquet',
  };
}

export async function verifyElectricityMeter(
  disco: DiscoId,
  meterNumber: string,
  meterType: 'Prepaid' | 'Postpaid',
  isOffline = false
): Promise<{ customerName: string; address: string }> {
  ensureOnline(isOffline);
  const res = await authedPost<{ customerName: string; address?: string }>('/api/vtu/verify', {
    kind: 'electricity',
    provider: disco,
    accountNumber: meterNumber,
    meterType,
  });
  return {
    customerName: res.customerName,
    address: res.address || 'Nigeria Service Address',
  };
}

export async function verifyBettingCustomer(
  bookmaker: string,
  userId: string,
  isOffline = false
): Promise<{ accountName: string }> {
  ensureOnline(isOffline);
  const res = await authedPost<{ customerName: string }>('/api/vtu/verify', {
    kind: 'betting',
    provider: bookmaker,
    accountNumber: userId,
  });
  return { accountName: res.customerName };
}

interface VendResponse {
  reference: string;
  status: 'success' | 'pending' | 'failed';
  token?: string;
  units?: string;
  eduPin?: string;
  eduSerial?: string;
}

export async function purchaseAirtime(params: {
  network: NetworkId;
  phone: string;
  amount: number;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'airtime',
    provider: params.network,
    recipient: params.phone,
    amount: params.amount,
    phone: params.phone,
  });

  const status =
    resp.status === 'failed'
      ? TxStatus.FAILED
      : resp.status === 'pending'
        ? TxStatus.PENDING
        : TxStatus.SUCCESS;
  const costPrice = Math.round(params.amount * 0.975);
  const balanceAfter =
    status === TxStatus.FAILED ? params.currentBalance : params.currentBalance - params.amount;

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.AIRTIME,
    title: `${getNetworkName(params.network)} Airtime Top-Up`,
    subtitle: params.phone,
    recipient: params.phone,
    providerLabel: `${getNetworkName(params.network)} VTU`,
    network: params.network,
    amount: params.amount,
    costPrice,
    fee: 0,
    status,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter,
    autoRefunded: status === TxStatus.FAILED,
    refundReason:
      status === TxStatus.FAILED
        ? `${getNetworkName(params.network)} gateway did not confirm delivery — ₦${params.amount.toLocaleString()} was not deducted.`
        : undefined,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function purchaseDataBundle(params: {
  plan: DataPlan;
  phone: string;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'data',
    provider: params.plan.network,
    recipient: params.phone,
    amount: params.plan.sellingPrice,
    variationCode: params.plan.id,
    providerPlanId: params.plan.providerPlanId,
    phone: params.phone,
  });

  const status =
    resp.status === 'failed'
      ? TxStatus.FAILED
      : resp.status === 'pending'
        ? TxStatus.PENDING
        : TxStatus.SUCCESS;
  const balanceAfter =
    status === TxStatus.FAILED
      ? params.currentBalance
      : params.currentBalance - params.plan.sellingPrice;

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.DATA,
    title: `${getNetworkName(params.plan.network)} ${params.plan.size} ${params.plan.category}`,
    subtitle: `${params.phone} · ${params.plan.validity}`,
    recipient: params.phone,
    providerLabel: `${getNetworkName(params.plan.network)} ${params.plan.category}`,
    network: params.plan.network,
    amount: params.plan.sellingPrice,
    costPrice: params.plan.resellerPrice,
    fee: 0,
    status,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter,
    autoRefunded: status === TxStatus.FAILED,
    refundReason:
      status === TxStatus.FAILED
        ? `Data vending route timed out — ₦${params.plan.sellingPrice.toLocaleString()} was automatically refunded.`
        : undefined,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function purchaseCableSubscription(params: {
  pkg: CablePackage;
  smartcard: string;
  customerName: string;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'cable',
    provider: params.pkg.provider,
    recipient: params.smartcard,
    amount: params.pkg.sellingPrice,
    variationCode: params.pkg.id,
  });

  const status =
    resp.status === 'failed'
      ? TxStatus.FAILED
      : resp.status === 'pending'
        ? TxStatus.PENDING
        : TxStatus.SUCCESS;

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.CABLE,
    title: `${params.pkg.name} Renewal`,
    subtitle: `${params.smartcard} · ${params.customerName}`,
    recipient: params.smartcard,
    providerLabel: params.pkg.provider.toUpperCase(),
    amount: params.pkg.sellingPrice,
    costPrice: params.pkg.resellerPrice,
    fee: 0,
    status,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter:
      status === TxStatus.FAILED
        ? params.currentBalance
        : params.currentBalance - params.pkg.sellingPrice,
    customerName: params.customerName,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function purchaseElectricityToken(params: {
  discoShort: string;
  discoFull: string;
  meterNumber: string;
  meterType: 'Prepaid' | 'Postpaid';
  customerName: string;
  amount: number;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'electricity',
    provider: params.discoShort.toLowerCase(),
    recipient: params.meterNumber,
    amount: params.amount,
    meterType: params.meterType,
  });

  const status =
    resp.status === 'failed'
      ? TxStatus.FAILED
      : resp.status === 'pending'
        ? TxStatus.PENDING
        : TxStatus.SUCCESS;
  const units = resp.units || `${(params.amount / 69).toFixed(1)} kWh`;

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.ELECTRICITY,
    title: `${params.discoShort} ${params.meterType} ${params.meterType === 'Prepaid' ? 'Token' : 'Bill'}`,
    subtitle: `${params.meterNumber} · ${units}`,
    recipient: params.meterNumber,
    providerLabel: `${params.discoFull} (${params.meterType})`,
    amount: params.amount,
    costPrice: Math.round(params.amount * 0.985),
    fee: 0,
    status,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter:
      status === TxStatus.FAILED ? params.currentBalance : params.currentBalance - params.amount,
    token: resp.token,
    units,
    customerName: params.customerName,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function purchaseBettingFunding(params: {
  bookmaker: string;
  userId: string;
  amount: number;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'betting',
    provider: params.bookmaker,
    recipient: params.userId,
    amount: params.amount,
  });

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.BETTING,
    title: `${params.bookmaker} Wallet Funding`,
    subtitle: `User ID: ${params.userId}`,
    recipient: params.userId,
    providerLabel: params.bookmaker,
    amount: params.amount,
    costPrice: Math.round(params.amount * 0.99),
    fee: 0,
    status: resp.status === 'failed' ? TxStatus.FAILED : TxStatus.SUCCESS,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter: params.currentBalance - params.amount,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function purchaseEducationPin(params: {
  examName: string;
  phone: string;
  quantity: number;
  unitPrice: number;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<Transaction> {
  ensureOnline(Boolean(params.isOffline));
  const total = params.unitPrice * params.quantity;
  const resp = await authedPost<VendResponse>('/api/vtu/vend', {
    service: 'education',
    provider: params.examName,
    recipient: params.phone,
    amount: total,
  });

  return {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.EDUCATION,
    title: `${params.examName} (${params.quantity}x)`,
    subtitle: `Sent to ${params.phone}`,
    recipient: params.phone,
    providerLabel: params.examName,
    amount: total,
    costPrice: Math.round(total * 0.95),
    fee: 0,
    status: TxStatus.SUCCESS,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter: params.currentBalance - total,
    eduPin: resp.eduPin,
    eduSerial: resp.eduSerial,
    paymentMethod: 'Babadata Wallet',
  };
}

export async function fetchUserVirtualAccounts(params: {
  fullName: string;
  phone: string;
  bvn?: string;
  nin?: string;
}): Promise<VirtualAccountsResponse> {
  const resp = await authedPost<VirtualAccountsResponse>(
    '/api/payments/virtual-accounts',
    params
  );
  return {
    accounts: Array.isArray(resp.accounts) ? resp.accounts : [],
    liveReady: Boolean(resp.liveReady && Array.isArray(resp.accounts) && resp.accounts.length > 0),
    requiresKyc: Boolean(resp.requiresKyc),
    providerMessage: resp.providerMessage,
    monnifyConfigured: Boolean(resp.monnifyConfigured),
    paystackConfigured: Boolean(resp.paystackConfigured),
  };
}

export async function fetchSettledVirtualDeposits(): Promise<VirtualDepositEvent[]> {
  const user = auth.currentUser;
  if (!user) return [];
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/payments/virtual-deposits', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { deposits?: VirtualDepositEvent[] };
    return Array.isArray(data.deposits) ? data.deposits : [];
  } catch {
    return [];
  }
}

export async function acknowledgeSettledVirtualDeposits(references: string[]): Promise<void> {
  if (references.length === 0) return;
  await authedPost<{ acknowledged: number }>('/api/payments/virtual-deposits/ack', {
    references,
  });
}

export interface InstantBankTransferResult {
  tx: Transaction;
  oneTimeAccount?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    expiresAt?: string;
  };
  authorizationUrl?: string;
}

export async function initiateInstantBankTransfer(params: {
  amount: number;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<InstantBankTransferResult> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<{
    reference: string;
    accountNumber?: string;
    accountName?: string;
    bankName?: string;
    expiresAt?: string;
    authorizationUrl?: string;
    source: string;
  }>('/api/payments/bank-transfer-checkout', {
    amount: params.amount,
  });

  const isOneTimeAccount = Boolean(resp.accountNumber);
  const bankLabel = resp.bankName || 'Paystack Bank Transfer';
  const recipient = resp.accountNumber || 'Paystack Checkout';

  const tx: Transaction = {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.WALLET_FUND,
    title: isOneTimeAccount ? `Wallet Top-Up (${bankLabel})` : 'Wallet Top-Up (Paystack Transfer)',
    subtitle: isOneTimeAccount
      ? `Transfer to ${resp.accountNumber} · Awaiting settlement`
      : 'Paystack Checkout · Awaiting settlement',
    recipient,
    providerLabel: isOneTimeAccount ? `${bankLabel} (One-Time)` : 'Paystack Checkout',
    amount: params.amount,
    costPrice: params.amount,
    fee: 0,
    status: TxStatus.PENDING,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter: params.currentBalance,
    paymentMethod: 'Bank Transfer',
  };

  return {
    tx,
    oneTimeAccount: resp.accountNumber
      ? {
          bankName: bankLabel,
          accountNumber: resp.accountNumber,
          accountName: resp.accountName || 'Babadata Paystack Transfer',
          expiresAt: resp.expiresAt,
        }
      : undefined,
    authorizationUrl: resp.authorizationUrl,
  };
}

export async function initiateWalletFunding(params: {
  method: 'Bank Transfer' | 'Card Checkout';
  amount: number;
  accountNumber: string;
  bankName?: string;
  currentBalance: number;
  isOffline?: boolean;
}): Promise<{ tx: Transaction; authorizationUrl?: string }> {
  ensureOnline(Boolean(params.isOffline));
  const resp = await authedPost<{
    reference: string;
    status: string;
    authorizationUrl?: string;
  }>('/api/payments/initialize', {
    amount: params.amount,
    method: params.method,
  });

  const selectedBank = params.bankName || 'Virtual Account';
  const tx: Transaction = {
    id: `tx_${Date.now()}`,
    reference: resp.reference,
    service: ServiceType.WALLET_FUND,
    title: params.method === 'Bank Transfer' ? `Wallet Top-Up (${selectedBank})` : 'Wallet Top-Up (Card)',
    subtitle:
      params.method === 'Bank Transfer'
        ? `Transfer to ${params.accountNumber} · Awaiting settlement`
        : 'Card authorization · Awaiting settlement',
    recipient: params.accountNumber || 'Card Checkout',
    providerLabel: params.method === 'Bank Transfer' ? `${selectedBank} Virtual Account` : 'Secured Card Gateway',
    amount: params.amount,
    costPrice: params.amount,
    fee: 0,
    status: TxStatus.PENDING,
    createdAt: new Date().toISOString(),
    balanceBefore: params.currentBalance,
    balanceAfter: params.currentBalance,
    paymentMethod: params.method,
  };
  return { tx, authorizationUrl: resp.authorizationUrl };
}

export async function checkTransactionStatus(
  tx: Transaction,
  currentBalance: number,
  isOffline = false
): Promise<{ updatedTx: Transaction; balanceDelta: number }> {
  ensureOnline(isOffline);
  if (tx.status !== TxStatus.PENDING) {
    return { updatedTx: tx, balanceDelta: 0 };
  }

  if (tx.service === ServiceType.WALLET_FUND) {
    const resp = await authedPost<{
      status: 'success' | 'pending' | 'failed';
      amountNaira?: number;
    }>('/api/payments/verify', {
      reference: tx.reference,
      accountNumber: tx.recipient,
      amount: tx.amount,
      paymentMethod: tx.paymentMethod,
    });
    if (resp.status === 'success') {
      const creditedAmount =
        typeof resp.amountNaira === 'number' && resp.amountNaira > 0
          ? resp.amountNaira
          : tx.amount;
      return {
        updatedTx: {
          ...tx,
          status: TxStatus.SUCCESS,
          subtitle: tx.subtitle.replace('Awaiting settlement', 'Full transfer credited automatically'),
          balanceBefore: currentBalance,
          balanceAfter: currentBalance + creditedAmount,
        },
        balanceDelta: creditedAmount,
      };
    }
    if (resp.status === 'failed') {
      return {
        updatedTx: {
          ...tx,
          status: TxStatus.FAILED,
          subtitle: 'Settlement failed',
        },
        balanceDelta: 0,
      };
    }
    return { updatedTx: tx, balanceDelta: 0 };
  }

  const resp = await authedPost<{ status: 'success' | 'pending' | 'failed' }>(
    '/api/vtu/requery',
    { reference: tx.reference }
  );

  if (resp.status === 'failed') {
    return {
      updatedTx: {
        ...tx,
        status: TxStatus.FAILED,
        autoRefunded: true,
        refundReason: `Provider could not deliver ${tx.title} — ₦${tx.amount.toLocaleString()} refunded automatically.`,
        balanceBefore: currentBalance,
        balanceAfter: currentBalance + tx.amount,
      },
      balanceDelta: tx.amount,
    };
  }

  return {
    updatedTx: {
      ...tx,
      status: resp.status === 'success' ? TxStatus.SUCCESS : TxStatus.PENDING,
    },
    balanceDelta: 0,
  };
}
