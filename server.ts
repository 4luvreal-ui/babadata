import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const MELEDATA_DEFAULT_BASE = 'https://api.meledata.ng/api/v1/developer';

const MELEDATA_NETWORK_IDS: Record<string, number> = {
  mtn: 1,
  glo: 2,
  '9mobile': 3,
  airtel: 4,
};

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
  rawBody?: Buffer;
}

interface ServerVirtualAccount {
  id: string;
  bankName: string;
  bankSlug: string;
  accountNumber: string;
  accountName: string;
  verified: boolean;
  isPrimary?: boolean;
  feeLabel: string;
  source: 'paystack' | 'monnify' | 'meledata';
}

interface ServerVirtualDeposit {
  reference: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  senderName?: string;
  settledAt: string;
}

const userVirtualAccountsStore = new Map<string, ServerVirtualAccount[]>();
const accountNumberToUid = new Map<string, string>();
const emailToUid = new Map<string, string>();
const paystackCustomerCodeByUid = new Map<string, string>();
const settledDepositsByUid = new Map<string, ServerVirtualDeposit[]>();
const acknowledgedRefsByUid = new Map<string, Set<string>>();
const paystackLastPollByUid = new Map<string, number>();
const monnifyLastPollByUid = new Map<string, number>();
const paystackCheckoutRefs = new Set<string>();

let monnifyTokenCache: { token: string; expiresAt: number } | null = null;

function getMonnifyConfig() {
  const apiKey = process.env.MONNIFY_API_KEY?.trim() || '';
  const secretKey = process.env.MONNIFY_SECRET_KEY?.trim() || '';
  const contractCode = process.env.MONNIFY_CONTRACT_CODE?.trim() || '';
  const defaultBase = apiKey.startsWith('MK_TEST_')
    ? 'https://sandbox.monnify.com'
    : 'https://api.monnify.com';
  const rawBase = process.env.MONNIFY_BASE_URL?.trim() || defaultBase;

  let baseUrl = defaultBase;
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'api.monnify.com' || parsed.hostname === 'sandbox.monnify.com')
    ) {
      baseUrl = rawBase.replace(/\/+$/, '');
    }
  } catch {
    baseUrl = 'https://api.monnify.com';
  }

  return {
    apiKey,
    secretKey,
    contractCode,
    baseUrl,
    configured: Boolean(apiKey && secretKey && contractCode),
  };
}

async function getMonnifyAccessToken(
  cfg: ReturnType<typeof getMonnifyConfig>
): Promise<string | null> {
  if (!cfg.configured) return null;
  if (monnifyTokenCache && Date.now() < monnifyTokenCache.expiresAt - 60_000) {
    return monnifyTokenCache.token;
  }
  try {
    const creds = Buffer.from(`${cfg.apiKey}:${cfg.secretKey}`).toString('base64');
    const resp = await fetch(`${cfg.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      requestSuccessful?: boolean;
      responseBody?: { accessToken?: string; expiresIn?: number };
    };
    if (json.requestSuccessful && json.responseBody?.accessToken) {
      const expiresInMs = Math.max(60, Number(json.responseBody.expiresIn || 1800)) * 1000;
      monnifyTokenCache = {
        token: json.responseBody.accessToken,
        expiresAt: Date.now() + expiresInMs,
      };
      return monnifyTokenCache.token;
    }
  } catch {
    // Ignore Monnify auth error
  }
  return null;
}

function mapMonnifyAccounts(
  rawAccounts: Array<{
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  }>,
  fallbackAccountName: string
): ServerVirtualAccount[] {
  return rawAccounts
    .filter((a) => Boolean(a.accountNumber && a.bankName))
    .map((a, idx) => {
      const bankName = String(a.bankName);
      const bankSlug = bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return {
        id: `mnf-${bankSlug}-${String(a.accountNumber).slice(-4)}`,
        bankName,
        bankSlug,
        accountNumber: String(a.accountNumber),
        accountName: String(a.accountName || fallbackAccountName),
        verified: true,
        isPrimary: idx === 0,
        feeLabel: '₦0 fee · Instant credit',
        source: 'monnify' as const,
      };
    });
}

async function fetchOrCreateMonnifyAccounts(params: {
  uid: string;
  email: string;
  fullName: string;
  bvn?: string;
  nin?: string;
}): Promise<{
  accounts: ServerVirtualAccount[];
  requiresKyc?: boolean;
  message?: string;
}> {
  const cfg = getMonnifyConfig();
  if (!cfg.configured) return { accounts: [] };

  const token = await getMonnifyAccessToken(cfg);
  if (!token) {
    return {
      accounts: [],
      message: 'Could not authenticate with Monnify. Verify MONNIFY_API_KEY and MONNIFY_SECRET_KEY.',
    };
  }

  const accountReference = `BBD-${params.uid}`.slice(0, 64);
  const displayName = `Babadata / ${params.fullName}`.slice(0, 100);

  try {
    const getRes = await fetch(
      `${cfg.baseUrl}/api/v2/bank-transfer/reserved-accounts/${encodeURIComponent(accountReference)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (getRes.ok) {
      const getJson = (await getRes.json()) as {
        requestSuccessful?: boolean;
        responseBody?: {
          accounts?: Array<{
            bankCode?: string;
            bankName?: string;
            accountNumber?: string;
            accountName?: string;
          }>;
        };
      };
      if (getJson.requestSuccessful && Array.isArray(getJson.responseBody?.accounts)) {
        const mapped = mapMonnifyAccounts(getJson.responseBody.accounts, displayName);
        if (mapped.length > 0) {
          return { accounts: mapped };
        }
      }
    }
  } catch {
    // Proceed to create if lookup failed
  }

  const cleanBvn = (params.bvn || '').replace(/\D/g, '');
  const cleanNin = (params.nin || '').replace(/\D/g, '');
  if (cleanBvn.length !== 11 && cleanNin.length !== 11) {
    return {
      accounts: [],
      requiresKyc: true,
      message:
        'Enter your 11-digit NIN or BVN once to issue your CBN-verified Moniepoint, Wema, and Sterling dedicated bank accounts.',
    };
  }

  try {
    const body: Record<string, unknown> = {
      accountReference,
      accountName: displayName,
      currencyCode: 'NGN',
      contractCode: cfg.contractCode,
      customerEmail: params.email,
      customerName: params.fullName,
      getAllAvailableBanks: true,
    };
    if (cleanBvn.length === 11) body.bvn = cleanBvn;
    if (cleanNin.length === 11) body.nin = cleanNin;

    const createRes = await fetch(`${cfg.baseUrl}/api/v2/bank-transfer/reserved-accounts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    const createJson = (await createRes.json()) as {
      requestSuccessful?: boolean;
      responseMessage?: string;
      responseBody?: {
        accounts?: Array<{
          bankCode?: string;
          bankName?: string;
          accountNumber?: string;
          accountName?: string;
        }>;
      };
    };

    if (createRes.ok && createJson.requestSuccessful && Array.isArray(createJson.responseBody?.accounts)) {
      const mapped = mapMonnifyAccounts(createJson.responseBody.accounts, displayName);
      if (mapped.length > 0) {
        return { accounts: mapped };
      }
    }

    return {
      accounts: [],
      requiresKyc: true,
      message: createJson.responseMessage || 'Monnify could not create reserved accounts with those details.',
    };
  } catch {
    return {
      accounts: [],
      message: 'Monnify reserved account service is temporarily unreachable.',
    };
  }
}

function recordVirtualDepositForUid(uid: string, deposit: ServerVirtualDeposit): void {
  if (!uid || !deposit.reference || !Number.isFinite(deposit.amount) || deposit.amount <= 0) {
    return;
  }
  const acked = acknowledgedRefsByUid.get(uid);
  if (acked?.has(deposit.reference)) {
    return;
  }
  const list = settledDepositsByUid.get(uid) || [];
  if (list.some((d) => d.reference === deposit.reference)) {
    return;
  }
  list.unshift(deposit);
  if (list.length > 30) list.length = 30;
  settledDepositsByUid.set(uid, list);
}

function indexUserVirtualAccounts(uid: string, email: string, accounts: ServerVirtualAccount[]): void {
  if (accounts.length > 0) {
    userVirtualAccountsStore.set(uid, accounts);
  }
  if (email) {
    emailToUid.set(email.toLowerCase(), uid);
  }
  for (const acct of accounts) {
    if (acct.accountNumber) {
      accountNumberToUid.set(acct.accountNumber, uid);
    }
  }
}

async function fetchOrAssignPaystackDVAs(params: {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  bvn?: string;
  paystackSecret: string;
}): Promise<{
  accounts: ServerVirtualAccount[];
  requiresKyc?: boolean;
  message?: string;
}> {
  const found: ServerVirtualAccount[] = [];
  if (!params.paystackSecret || !params.email) return { accounts: found };

  try {
    const custRes = await fetch(
      `https://api.paystack.co/customer/${encodeURIComponent(params.email)}`,
      {
        headers: { Authorization: `Bearer ${params.paystackSecret}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (custRes.ok) {
      const custJson = (await custRes.json()) as {
        status?: boolean;
        data?: {
          customer_code?: string;
          dedicated_account?: {
            account_number?: string;
            account_name?: string;
            active?: boolean;
            bank?: { name?: string; slug?: string };
          };
          dedicated_accounts?: Array<{
            account_number?: string;
            account_name?: string;
            active?: boolean;
            bank?: { name?: string; slug?: string };
          }>;
        };
      };

      if (custJson.data?.customer_code) {
        paystackCustomerCodeByUid.set(params.uid, custJson.data.customer_code);
      }

      const rawList = [
        ...(Array.isArray(custJson.data?.dedicated_accounts) ? custJson.data.dedicated_accounts : []),
        ...(custJson.data?.dedicated_account ? [custJson.data.dedicated_account] : []),
      ];

      for (const dva of rawList) {
        if (dva?.account_number && dva.active !== false) {
          const bankName = dva.bank?.name || 'Wema Bank';
          const bankSlug = dva.bank?.slug || bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          if (!found.some((a) => a.accountNumber === dva.account_number)) {
            found.push({
              id: `ps-${bankSlug}-${dva.account_number.slice(-4)}`,
              bankName,
              bankSlug,
              accountNumber: dva.account_number,
              accountName: dva.account_name || `Babadata / ${params.fullName}`,
              verified: true,
              isPrimary: found.length === 0,
              feeLabel: '₦0 fee · Instant credit',
              source: 'paystack',
            });
          }
        }
      }
    }

    if (found.length > 0) {
      return { accounts: found };
    }

    const cleanPhone = params.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return {
        accounts: [],
        requiresKyc: true,
        message: 'Add your phone number below to check/assign a Paystack Dedicated Virtual Account, or use Instant Bank Transfer.',
      };
    }

    const parts = params.fullName.trim().split(/\s+/);
    const firstName = parts[0] || 'Babadata';
    const lastName = parts.slice(1).join(' ') || 'Customer';
    const normalizedPhone = params.phone.startsWith('+')
      ? params.phone
      : `+234${cleanPhone.replace(/^0/, '')}`;
    const cleanBvn = (params.bvn || '').replace(/\D/g, '');

    const assignPayload: Record<string, unknown> = {
      email: params.email,
      first_name: firstName,
      last_name: lastName,
      phone: normalizedPhone,
      preferred_bank: 'wema-bank',
      country: 'NG',
    };
    if (cleanBvn.length === 11) {
      assignPayload.bvn = cleanBvn;
    }

    const assignRes = await fetch('https://api.paystack.co/dedicated_account/assign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.paystackSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(assignPayload),
      signal: AbortSignal.timeout(8000),
    });

    const assignJson = (await assignRes.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        account_number?: string;
        account_name?: string;
        bank?: { name?: string; slug?: string };
        customer?: { customer_code?: string };
      };
    };

    if (assignJson.data?.customer?.customer_code) {
      paystackCustomerCodeByUid.set(params.uid, assignJson.data.customer.customer_code);
    }

    if (assignRes.ok && assignJson.status && assignJson.data?.account_number) {
      const bankName = assignJson.data.bank?.name || 'Wema Bank';
      const bankSlug = assignJson.data.bank?.slug || 'wema-bank';
      found.push({
        id: `ps-${bankSlug}-${assignJson.data.account_number.slice(-4)}`,
        bankName,
        bankSlug,
        accountNumber: assignJson.data.account_number,
        accountName: assignJson.data.account_name || `Babadata / ${params.fullName}`,
        verified: true,
        isPrimary: true,
        feeLabel: '₦0 fee · Instant credit',
        source: 'paystack',
      });
      return { accounts: found };
    }

    const msg = assignJson.message || 'Dedicated Virtual Accounts require a Registered Business on Paystack.';
    return {
      accounts: [],
      requiresKyc: msg.toLowerCase().includes('bvn') || msg.toLowerCase().includes('validation'),
      message: msg,
    };
  } catch {
    return {
      accounts: [],
      message: 'Paystack DVA service temporarily unreachable.',
    };
  }
}

function getMeledataConfig() {
  const token = process.env.MELEDATA_API_TOKEN?.trim() || '';
  const rawBase = process.env.MELEDATA_BASE_URL?.trim() || MELEDATA_DEFAULT_BASE;

  let baseUrl = MELEDATA_DEFAULT_BASE;
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'api.meledata.ng' || parsed.hostname.endsWith('.meledata.ng'))
    ) {
      baseUrl = rawBase.replace(/\/+$/, '');
    }
  } catch {
    baseUrl = MELEDATA_DEFAULT_BASE;
  }

  return {
    token,
    baseUrl,
    configured: Boolean(token),
  };
}

function getPaystackSecret(): string {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || '';
}

function normalizeProviderStatus(rawStatus: unknown): 'success' | 'pending' | 'failed' {
  const val = String(rawStatus || '').toLowerCase();
  if (['success', 'successful', 'delivered', 'completed', 'true'].includes(val)) {
    return 'success';
  }
  if (['pending', 'processing', 'initiated', 'queued'].includes(val)) {
    return 'pending';
  }
  return 'failed';
}

async function callMeledata(
  endpointPath: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<{
  ok: boolean;
  status: number;
  isJson: boolean;
  raw: unknown;
  data: Record<string, unknown>;
}> {
  const cfg = getMeledataConfig();
  const resp = await fetch(`${cfg.baseUrl}${endpointPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: method === 'POST' && body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });

  const text = await resp.text();
  let raw: unknown = {};
  let isJson = false;
  try {
    raw = text ? JSON.parse(text) : {};
    isJson = true;
  } catch {
    raw = {};
    isJson = false;
  }
  const data =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return { ok: resp.ok, status: resp.status, isJson, raw, data };
}

interface NormalizedMeledataPlan {
  id: number | string;
  network?: string | number;
  name?: string;
  plan?: string;
  amount?: number | string;
  validity?: string;
  type?: string;
}

function inferNetworkHint(key: string, currentHint?: string): string | undefined {
  const k = key.toLowerCase();
  if (k.includes('mtn')) return 'MTN';
  if (k.includes('airtel')) return 'Airtel';
  if (k.includes('glo')) return 'Glo';
  if (k.includes('9mobile') || k.includes('etisalat')) return '9mobile';
  return currentHint;
}

function extractMeledataPlans(
  node: unknown,
  hintNetwork?: string,
  seen = new Set<string>(),
  out: NormalizedMeledataPlan[] = []
): NormalizedMeledataPlan[] {
  if (!node || out.length >= 200) return out;

  if (Array.isArray(node)) {
    for (const item of node) {
      extractMeledataPlans(item, hintNetwork, seen, out);
    }
    return out;
  }

  if (typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    const rawId = rec.id ?? rec.plan_id ?? rec.dataplan_id ?? rec.variation_code;
    const rawPlan = rec.plan ?? rec.name ?? rec.plan_name ?? rec.title ?? rec.size;
    const rawAmount = rec.amount ?? rec.price ?? rec.plan_amount ?? rec.reseller_price ?? rec.selling_price;

    if (
      (typeof rawId === 'number' || (typeof rawId === 'string' && rawId.trim().length > 0)) &&
      (rawPlan !== undefined || rawAmount !== undefined)
    ) {
      const key = `${String(rawId)}:${String(rawPlan ?? '')}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({
          id: rawId,
          network: (rec.network ?? rec.network_name ?? hintNetwork) as string | number | undefined,
          name: rawPlan !== undefined ? String(rawPlan) : undefined,
          plan: rec.plan !== undefined ? String(rec.plan) : undefined,
          amount: rawAmount as number | string | undefined,
          validity: (rec.validity ?? rec.month_validate ?? rec.duration) as string | undefined,
          type: (rec.type ?? rec.plan_type ?? rec.category) as string | undefined,
        });
      }
      return out;
    }

    for (const [key, val] of Object.entries(rec)) {
      if (val && typeof val === 'object') {
        extractMeledataPlans(val, inferNetworkHint(key, hintNetwork), seen, out);
      }
    }
  }

  return out;
}

function extractWalletBalance(node: unknown): number | string | null {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return null;
  const rec = node as Record<string, unknown>;
  for (const key of ['balance', 'wallet_balance', 'wallet', 'Account_Balance', 'available_balance']) {
    const val = rec[key];
    if (typeof val === 'number' || (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val)))) {
      return Number(val);
    }
  }
  if (rec.data && typeof rec.data === 'object') {
    const nested = extractWalletBalance(rec.data);
    if (nested !== null) return nested;
  }
  if (rec.user && typeof rec.user === 'object') {
    const nested = extractWalletBalance(rec.user);
    if (nested !== null) return nested;
  }
  return null;
}

/**
 * Verifies Firebase Auth ID token via Google Identity Toolkit REST lookup.
 */
async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid session token.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Unable to verify Firebase user.' });
      return;
    }

    req.authUser = {
      uid: user.localId,
      email: user.email || '',
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(502).json({ error: 'Authentication verification temporarily unavailable.' });
  }
}

function makeReference(prefix = 'BBD'): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString().slice(-6)}-${rand}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    const meledata = getMeledataConfig();
    res.json({
      ok: true,
      provider: 'meledata',
      meledataConfigured: meledata.configured,
      paystackConfigured: Boolean(getPaystackSecret()),
      monnifyConfigured: getMonnifyConfig().configured,
    });
  });

  app.get('/api/vtu/provider-status', requireFirebaseAuth, (_req, res) => {
    const meledata = getMeledataConfig();
    res.json({
      providerName: 'MeleData',
      meledataConfigured: meledata.configured,
      meledataBaseUrl: meledata.baseUrl,
      paystackConfigured: Boolean(getPaystackSecret()),
      monnifyConfigured: getMonnifyConfig().configured,
    });
  });

  // Fetch live data plan IDs & wallet balance from MeleData (for Admin mapping)
  app.get('/api/vtu/meledata-plans', requireFirebaseAuth, async (_req, res) => {
    const meledata = getMeledataConfig();
    if (!meledata.configured) {
      res.status(400).json({
        error: 'MELEDATA_API_TOKEN is not configured yet in Settings → Secrets.',
      });
      return;
    }

    try {
      const planEndpoints = ['/plans', '/data/plans', '/services', '/data'];
      const balanceEndpoints = ['/balance', '/wallet', '/user'];

      const [planResults, balanceResults] = await Promise.all([
        Promise.all(planEndpoints.map(async (ep) => ({ ep, res: await callMeledata(ep, 'GET') }))),
        Promise.all(balanceEndpoints.map(async (ep) => ({ ep, res: await callMeledata(ep, 'GET') }))),
      ]);

      const unauthorizedHit = [...planResults, ...balanceResults].find(
        (r) => r.res.status === 401 || r.res.status === 403
      );
      if (unauthorizedHit) {
        res.status(401).json({
          error:
            (unauthorizedHit.res.data.message as string) ||
            'MeleData rejected your MELEDATA_API_TOKEN (401 Unauthorized). Double-check the token in Settings → Secrets.',
        });
        return;
      }

      let plans: NormalizedMeledataPlan[] = [];
      let endpointUsed = '';
      for (const item of planResults) {
        if (item.res.ok && item.res.isJson) {
          const extracted = extractMeledataPlans(item.res.raw);
          if (extracted.length > 0) {
            plans = extracted;
            endpointUsed = item.ep;
            break;
          }
        }
      }

      let walletBalance: number | string | null = null;
      for (const item of [...balanceResults, ...planResults]) {
        if (item.res.ok && item.res.isJson) {
          const found = extractWalletBalance(item.res.raw);
          if (found !== null) {
            walletBalance = found;
            break;
          }
        }
      }

      const anyOkJson = [...planResults, ...balanceResults].some((r) => r.res.ok && r.res.isJson);
      const diagnostic =
        plans.length > 0
          ? `Loaded ${plans.length} plans from MeleData (${endpointUsed}).`
          : anyOkJson
            ? 'MeleData token is valid, but MeleData did not return a JSON plans list on /plans or /data/plans. Enter the Plan IDs shown in your meledata.ng/developer dashboard table (e.g. 530) directly into the MeleData ID column below.'
            : 'MeleData responded on the developer URL without a JSON catalog endpoint (likely dashboard-only plan IDs). Copy Plan IDs from meledata.ng/developer into the MeleData ID column below.';

      res.json({
        plans,
        walletBalance,
        endpointUsed,
        diagnostic,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach MeleData API.' });
    }
  });

  // Verify Cable Smartcard / Electricity Meter / Betting ID
  app.post('/api/vtu/verify', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const { kind, provider, accountNumber, meterType } = req.body as {
      kind?: string;
      provider?: string;
      accountNumber?: string;
      meterType?: 'Prepaid' | 'Postpaid';
    };

    if (!kind || !provider || !accountNumber || typeof accountNumber !== 'string') {
      res.status(400).json({ error: 'Provider and account/meter number are required.' });
      return;
    }

    const cleanNum = accountNumber.trim();
    const meledata = getMeledataConfig();

    if (meledata.configured && (kind === 'cable' || kind === 'electricity')) {
      try {
        const endpoint = kind === 'cable' ? '/cable/verify' : '/electricity/verify';
        const payload =
          kind === 'cable'
            ? { cable: provider.toLowerCase(), smartcard: cleanNum, iuc: cleanNum }
            : {
                disco: provider.toLowerCase(),
                meter_number: cleanNum,
                meter_type: (meterType || 'Prepaid').toLowerCase(),
              };

        const result = await callMeledata(endpoint, 'POST', payload);
        const nested = (result.data.data as Record<string, unknown> | undefined) || result.data;
        const customerName =
          (nested.customer_name as string) ||
          (nested.name as string) ||
          (nested.Customer_Name as string) ||
          '';

        if (result.ok && customerName) {
          res.json({
            customerName,
            currentBouquet: (nested.current_bouquet as string) || '',
            address: (nested.address as string) || '',
            source: 'meledata',
          });
          return;
        }
        res.status(400).json({
          error: (result.data.message as string) || 'Customer verification failed on MeleData.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'MeleData verification endpoint unreachable.' });
        return;
      }
    }

    // Sandbox verification fallback when MELEDATA_API_TOKEN is not yet configured
    const digits = cleanNum.replace(/\D/g, '');
    if (kind === 'cable') {
      if (digits.length < 10) {
        res.status(400).json({ error: 'Smartcard / IUC number must be at least 10 digits.' });
        return;
      }
      if (digits.endsWith('000')) {
        res.status(404).json({ error: `Smartcard ${digits} not found on ${provider.toUpperCase()}.` });
        return;
      }
      const names = ['ADEYEMI OLUWASEUN', 'CHUKWUEMEKA IKECHUKWU', 'FATIMA ABDULLAHI', 'BABATUNDE LAWAL'];
      const bouquets: Record<string, string> = {
        dstv: 'DStv Confam',
        gotv: 'GOtv Jolli',
        startimes: 'StarTimes Classic',
      };
      const idx = parseInt(digits.slice(-2), 10) % names.length;
      res.json({
        customerName: names[idx],
        currentBouquet: bouquets[provider.toLowerCase()] || 'Active Bouquet',
        source: 'sandbox',
      });
      return;
    }

    if (kind === 'electricity') {
      if (digits.length < 10 || digits.length > 13) {
        res.status(400).json({ error: 'Enter a valid 10 to 13 digit meter number.' });
        return;
      }
      if (digits.endsWith('000')) {
        res.status(404).json({ error: `Meter ${digits} not found under ${provider.toUpperCase()}.` });
        return;
      }
      const profiles = [
        { customerName: 'OKAFOR CHINEDU E.', address: '14 Admiralty Way, Lekki Phase 1, Lagos' },
        { customerName: 'SULAIMAN IBRAHIM', address: 'Plot 22 Aminu Kano Cres, Wuse II, Abuja' },
        { customerName: 'OLANIYAN GRACE T.', address: '8 Bodija Estate Rd, Ibadan, Oyo' },
      ];
      const idx = parseInt(digits.slice(-2), 10) % profiles.length;
      res.json({ ...profiles[idx], source: 'sandbox' });
      return;
    }

    if (cleanNum.length < 4) {
      res.status(400).json({ error: `Enter a valid ${provider} User ID.` });
      return;
    }
    res.json({
      customerName: `Verified ${provider} · ${cleanNum.toUpperCase()}`,
      source: 'sandbox',
    });
  });

  // Vend Airtime / Data / Cable / Electricity / Betting / Education via MeleData
  app.post('/api/vtu/vend', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const {
      service,
      provider,
      recipient,
      amount,
      variationCode,
      providerPlanId,
      meterType,
      phone,
    } = req.body as {
      service?: string;
      provider?: string;
      recipient?: string;
      amount?: number;
      variationCode?: string;
      providerPlanId?: number;
      meterType?: string;
      phone?: string;
    };

    if (!service || !provider || !recipient || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Invalid purchase payload.' });
      return;
    }

    const meledata = getMeledataConfig();
    const fallbackRef = makeReference('MLD');

    if (meledata.configured && ['airtime', 'data', 'cable', 'electricity'].includes(service)) {
      try {
        let endpoint = '/data';
        let body: Record<string, unknown> = {};

        if (service === 'data') {
          endpoint = '/data';
          const networkInt = MELEDATA_NETWORK_IDS[provider.toLowerCase()] ?? 1;
          const planValue =
            typeof providerPlanId === 'number' && providerPlanId > 0
              ? providerPlanId
              : Number(variationCode) || variationCode;
          body = {
            network: networkInt,
            plan: planValue,
            phone: String(phone || recipient).trim(),
            ported_number: true,
          };
        } else if (service === 'airtime') {
          endpoint = '/airtime';
          const networkInt = MELEDATA_NETWORK_IDS[provider.toLowerCase()] ?? 1;
          body = {
            network: networkInt,
            amount,
            phone: String(recipient).trim(),
            airtime_type: 'VTU',
            ported_number: true,
          };
        } else if (service === 'cable') {
          endpoint = '/cable';
          body = {
            cable: provider.toLowerCase(),
            plan: variationCode,
            smartcard: String(recipient).trim(),
          };
        } else if (service === 'electricity') {
          endpoint = '/electricity';
          body = {
            disco: provider.toLowerCase(),
            meter_number: String(recipient).trim(),
            meter_type: (meterType || 'Prepaid').toLowerCase(),
            amount,
          };
        }

        const result = await callMeledata(endpoint, 'POST', body);
        const nested = (result.data.data as Record<string, unknown> | undefined) || result.data;
        const rawStatus = nested.status ?? result.data.status ?? (result.ok ? 'success' : 'failed');
        const status = normalizeProviderStatus(rawStatus);

        const reference =
          (nested.reference as string) ||
          (nested.transaction_id as string) ||
          (nested.ident as string) ||
          (result.data.reference as string) ||
          fallbackRef;

        res.json({
          reference,
          status,
          token: (nested.token as string) || (nested.purchased_code as string) || undefined,
          units: (nested.units as string) || undefined,
          message: (result.data.message as string) || 'Processed via MeleData',
          source: 'meledata',
        });
        return;
      } catch {
        res.status(502).json({ error: 'MeleData vending endpoint unreachable.' });
        return;
      }
    }

    // Sandbox deterministic behavior (numbers ending in 9999 fail+refund, 8888 pend)
    const cleanTarget = String(recipient).trim();
    const status = cleanTarget.endsWith('9999')
      ? 'failed'
      : cleanTarget.endsWith('8888')
        ? 'pending'
        : 'success';

    const randomDigits = (len: number) =>
      Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join('');

    const token =
      service === 'electricity' && meterType === 'Prepaid' && status === 'success'
        ? `${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}`
        : undefined;

    const units = service === 'electricity' && status === 'success' ? `${(amount / 69).toFixed(1)} kWh` : undefined;
    const eduPin =
      service === 'education'
        ? `${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}`
        : undefined;
    const eduSerial = service === 'education' ? `WRN${randomDigits(8)}` : undefined;

    res.json({
      reference: fallbackRef,
      status,
      token,
      units,
      eduPin,
      eduSerial,
      source: 'sandbox',
    });
  });

  // Requery a Pending Transaction on MeleData
  app.post('/api/vtu/requery', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const { reference } = req.body as { reference?: string };
    if (!reference || typeof reference !== 'string') {
      res.status(400).json({ error: 'Transaction reference is required.' });
      return;
    }

    const meledata = getMeledataConfig();
    if (meledata.configured) {
      try {
        const result = await callMeledata(`/transactions/${encodeURIComponent(reference)}`, 'GET');
        const nested = (result.data.data as Record<string, unknown> | undefined) || result.data;
        const status = normalizeProviderStatus(nested.status ?? result.data.status);
        res.json({ status, source: 'meledata' });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to requery MeleData.' });
        return;
      }
    }

    res.json({ status: 'success', source: 'sandbox' });
  });

  // MeleData Webhook Receiver (Vending updates & Virtual Account transfers)
  app.post('/api/webhooks/meledata', (req, res) => {
    const webhookSecret = process.env.MELEDATA_WEBHOOK_SECRET?.trim() || '';
    if (webhookSecret) {
      const incomingSig = String(req.headers['x-meledata-signature'] || req.headers['x-webhook-secret'] || '');
      const expectedBuf = Buffer.from(webhookSecret, 'utf8');
      const incomingBuf = Buffer.from(incomingSig, 'utf8');
      if (
        expectedBuf.length !== incomingBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, incomingBuf)
      ) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const payload = (body.data as Record<string, unknown> | undefined) || body;
    const acctNum = String(payload.account_number || payload.virtual_account_number || '').trim();
    const rawAmt = Number(payload.amount || payload.amount_paid || 0);
    const ref = String(payload.reference || payload.transaction_id || makeReference('VA')).trim();
    const status = String(payload.status || body.status || 'success').toLowerCase();

    if (acctNum && Number.isFinite(rawAmt) && rawAmt > 0 && ['success', 'successful', 'completed'].includes(status)) {
      const uid = accountNumberToUid.get(acctNum) || emailToUid.get(String(payload.email || '').toLowerCase());
      if (uid) {
        recordVirtualDepositForUid(uid, {
          reference: ref,
          amount: rawAmt,
          bankName: String(payload.bank_name || 'Verified Virtual Account'),
          accountNumber: acctNum,
          senderName: payload.sender_name ? String(payload.sender_name) : undefined,
          settledAt: new Date().toISOString(),
        });
      }
    }

    res.json({ received: true });
  });

  // Paystack Webhook Receiver (Dedicated Virtual Accounts & Instant Bank Transfers)
  app.post('/api/webhooks/paystack', (req: AuthenticatedRequest, res) => {
    const paystackSecret = getPaystackSecret();
    if (!paystackSecret) {
      res.status(400).json({ error: 'PAYSTACK_SECRET_KEY is not configured.' });
      return;
    }

    const signature = String(req.headers['x-paystack-signature'] || '');
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const expectedSig = crypto.createHmac('sha512', paystackSecret).update(rawBody).digest('hex');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    const incomingBuf = Buffer.from(signature, 'utf8');

    if (
      !signature ||
      expectedBuf.length !== incomingBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, incomingBuf)
    ) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    const event = (req.body || {}) as {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        channel?: string;
        paid_at?: string;
        customer?: { email?: string; customer_code?: string };
        authorization?: { channel?: string; sender_name?: string; receiver_bank_account_number?: string; receiver_bank?: string };
        metadata?: { receiver_bank_account_number?: string };
        dedicated_account?: { account_number?: string; account_name?: string; bank?: { name?: string; slug?: string } };
        bank?: { name?: string; slug?: string };
        account_number?: string;
        account_name?: string;
      };
    };

    const evtName = event.event || '';
    const data = event.data;

    if (evtName === 'dedicatedaccount.assign.success' && data?.account_number) {
      const custEmail = (data.customer?.email || '').toLowerCase();
      const uid = emailToUid.get(custEmail);
      if (uid) {
        const existing = userVirtualAccountsStore.get(uid) || [];
        const bankName = data.bank?.name || 'Wema Bank';
        const bankSlug = data.bank?.slug || bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const nextAcct: ServerVirtualAccount = {
          id: `ps-${bankSlug}-${data.account_number.slice(-4)}`,
          bankName,
          bankSlug,
          accountNumber: data.account_number,
          accountName: data.account_name || 'Babadata User',
          verified: true,
          isPrimary: true,
          feeLabel: '₦0 fee · Instant credit',
          source: 'paystack',
        };
        const merged = [
          nextAcct,
          ...existing.filter((a) => a.accountNumber !== data.account_number),
        ].slice(0, 4);
        indexUserVirtualAccounts(uid, custEmail, merged);
      }
    }

    if (evtName === 'charge.success' && data && typeof data.amount === 'number' && data.amount > 0) {
      const acctNum =
        data.dedicated_account?.account_number ||
        data.authorization?.receiver_bank_account_number ||
        data.metadata?.receiver_bank_account_number ||
        '';
      const custEmail = (data.customer?.email || '').toLowerCase();
      const uid = (acctNum && accountNumberToUid.get(acctNum)) || (custEmail && emailToUid.get(custEmail));
      if (uid) {
        const amountNaira = Math.round((data.amount / 100) * 100) / 100;
        const bankName =
          data.dedicated_account?.bank?.name ||
          data.authorization?.receiver_bank ||
          'Dedicated Virtual Account';
        recordVirtualDepositForUid(uid, {
          reference: data.reference || makeReference('PSV'),
          amount: amountNaira,
          bankName,
          accountNumber: acctNum || 'Virtual Account',
          senderName: data.authorization?.sender_name,
          settledAt: data.paid_at || new Date().toISOString(),
        });
      }
    }

    res.json({ received: true });
  });

  // Monnify Webhook Receiver (Reserved Account Bank Transfers)
  app.post('/api/webhooks/monnify', (req: AuthenticatedRequest, res) => {
    const monnify = getMonnifyConfig();
    if (!monnify.secretKey) {
      res.status(400).json({ error: 'MONNIFY_SECRET_KEY is not configured.' });
      return;
    }

    const signature = String(req.headers['monnify-signature'] || '');
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const expectedSig = crypto.createHmac('sha512', monnify.secretKey).update(rawBody).digest('hex');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    const incomingBuf = Buffer.from(signature, 'utf8');

    if (
      !signature ||
      expectedBuf.length !== incomingBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, incomingBuf)
    ) {
      res.status(401).json({ error: 'Invalid Monnify webhook signature.' });
      return;
    }

    const payload = (req.body || {}) as {
      eventType?: string;
      eventData?: {
        transactionReference?: string;
        paymentReference?: string;
        amountPaid?: number;
        paidOn?: string;
        paymentStatus?: string;
        customer?: { email?: string; name?: string };
        product?: { reference?: string; type?: string };
        destinationAccountInformation?: {
          accountNumber?: string;
          bankName?: string;
        };
        paymentSourceInformation?: Array<{
          accountName?: string;
          bankName?: string;
        }>;
      };
    };

    const data = payload.eventData;
    if (
      payload.eventType === 'SUCCESSFUL_TRANSACTION' &&
      data &&
      typeof data.amountPaid === 'number' &&
      data.amountPaid > 0
    ) {
      const acctNum = data.destinationAccountInformation?.accountNumber || '';
      const prodRef = data.product?.reference || '';
      const uidFromProd = prodRef.startsWith('BBD-') ? prodRef.slice(4) : '';
      const uid =
        (acctNum && accountNumberToUid.get(acctNum)) ||
        uidFromProd ||
        emailToUid.get((data.customer?.email || '').toLowerCase());

      if (uid) {
        recordVirtualDepositForUid(uid, {
          reference: data.transactionReference || data.paymentReference || makeReference('MNF'),
          amount: data.amountPaid,
          bankName: data.destinationAccountInformation?.bankName || 'Monnify Virtual Account',
          accountNumber: acctNum || 'Dedicated Account',
          senderName: data.paymentSourceInformation?.[0]?.accountName || data.customer?.name,
          settledAt: data.paidOn || new Date().toISOString(),
        });
      }
    }

    res.json({ received: true });
  });

  // Get or Provision User's Verified Dedicated Virtual Accounts (Live NIBSS Only)
  app.post('/api/payments/virtual-accounts', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const email = req.authUser!.email;
    const { fullName, phone, bvn, nin } = (req.body || {}) as {
      fullName?: string;
      phone?: string;
      bvn?: string;
      nin?: string;
    };

    const safeName = (typeof fullName === 'string' && fullName.trim() ? fullName.trim() : email.split('@')[0] || 'User').slice(0, 80);
    const safePhone = typeof phone === 'string' ? phone.trim() : '';

    const monnifyCfg = getMonnifyConfig();
    const paystackSecret = getPaystackSecret();

    const cached = userVirtualAccountsStore.get(uid);
    if (cached && cached.length > 0) {
      indexUserVirtualAccounts(uid, email, cached);
      res.json({
        accounts: cached,
        liveReady: true,
        monnifyConfigured: monnifyCfg.configured,
        paystackConfigured: Boolean(paystackSecret),
      });
      return;
    }

    let accounts: ServerVirtualAccount[] = [];
    let requiresKyc = false;
    let providerMessage = '';

    if (monnifyCfg.configured) {
      const monnifyRes = await fetchOrCreateMonnifyAccounts({
        uid,
        email,
        fullName: safeName,
        bvn: typeof bvn === 'string' ? bvn : undefined,
        nin: typeof nin === 'string' ? nin : undefined,
      });
      accounts = monnifyRes.accounts;
      requiresKyc = Boolean(monnifyRes.requiresKyc);
      if (monnifyRes.message) providerMessage = monnifyRes.message;
    }

    if (accounts.length === 0 && paystackSecret) {
      const psRes = await fetchOrAssignPaystackDVAs({
        uid,
        email,
        fullName: safeName,
        phone: safePhone,
        bvn: typeof bvn === 'string' ? bvn : undefined,
        paystackSecret,
      });
      accounts = psRes.accounts;
      requiresKyc = requiresKyc || Boolean(psRes.requiresKyc);
      if (psRes.message && !providerMessage) providerMessage = psRes.message;
    }

    if (accounts.length > 0) {
      indexUserVirtualAccounts(uid, email, accounts);
      res.json({
        accounts,
        liveReady: true,
        monnifyConfigured: monnifyCfg.configured,
        paystackConfigured: Boolean(paystackSecret),
      });
      return;
    }

    indexUserVirtualAccounts(uid, email, []);
    res.json({
      accounts: [],
      liveReady: false,
      requiresKyc,
      providerMessage:
        providerMessage ||
        (!monnifyCfg.configured && !paystackSecret
          ? 'Live bank virtual accounts require Monnify or Paystack credentials in Settings → Secrets.'
          : undefined),
      monnifyConfigured: monnifyCfg.configured,
      paystackConfigured: Boolean(paystackSecret),
    });
  });

  // Generate a Real One-Time NIBSS Bank Transfer Account via Paystack Pay-with-Transfer
  app.post('/api/payments/bank-transfer-checkout', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const email = req.authUser!.email;
    const { amount } = (req.body || {}) as { amount?: number };
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 100 || amount > 1000000) {
      res.status(400).json({ error: 'Funding amount must be between ₦100 and ₦1,000,000.' });
      return;
    }

    const paystackSecret = getPaystackSecret();
    if (!paystackSecret) {
      res.status(400).json({
        error: 'PAYSTACK_SECRET_KEY is not configured in Settings → Secrets yet.',
      });
      return;
    }

    const reference = makeReference('FND');
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();

    try {
      const chargeRes = await fetch('https://api.paystack.co/charge', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(amount * 100),
          reference,
          bank_transfer: { account_expires_at: expiresAt },
        }),
        signal: AbortSignal.timeout(10000),
      });

      const chargeData = (await chargeRes.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          reference?: string;
          status?: string;
          account_number?: string;
          account_name?: string;
          account_expires_at?: string;
          bank?: { name?: string };
        };
      };

      if (chargeRes.ok && chargeData.status && chargeData.data?.account_number) {
        const ref = chargeData.data.reference || reference;
        paystackCheckoutRefs.add(ref);
        res.json({
          reference: ref,
          accountNumber: chargeData.data.account_number,
          accountName: chargeData.data.account_name || 'Babadata Paystack Transfer',
          bankName: chargeData.data.bank?.name || 'Paystack-Titan',
          expiresAt: chargeData.data.account_expires_at || expiresAt,
          source: 'paystack_transfer',
        });
        return;
      }

      // Fallback to Paystack Hosted Checkout with Bank Transfer channel enabled
      const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(amount * 100),
          reference,
          channels: ['bank_transfer', 'card', 'ussd'],
        }),
        signal: AbortSignal.timeout(10000),
      });

      const initData = (await initRes.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; reference?: string };
      };

      if (initRes.ok && initData.status && initData.data?.authorization_url) {
        const ref = initData.data.reference || reference;
        paystackCheckoutRefs.add(ref);
        res.json({
          reference: ref,
          authorizationUrl: initData.data.authorization_url,
          source: 'paystack_checkout',
        });
        return;
      }

      res.status(400).json({
        error: initData.message || chargeData.message || 'Unable to generate Paystack bank transfer account.',
      });
    } catch {
      res.status(502).json({ error: 'Paystack gateway unreachable.' });
    }
  });

  // Check Incoming Settled Virtual Account Transfers (Instant Auto-Credit Feed)
  app.get('/api/payments/virtual-deposits', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const email = req.authUser!.email;
    const paystackSecret = getPaystackSecret();

    if (paystackSecret) {
      const lastPoll = paystackLastPollByUid.get(uid) || 0;
      if (Date.now() - lastPoll >= 8000) {
        paystackLastPollByUid.set(uid, Date.now());
        try {
          let custCode = paystackCustomerCodeByUid.get(uid);
          if (!custCode && email) {
            const custRes = await fetch(
              `https://api.paystack.co/customer/${encodeURIComponent(email)}`,
              {
                headers: { Authorization: `Bearer ${paystackSecret}` },
                signal: AbortSignal.timeout(6000),
              }
            );
            if (custRes.ok) {
              const custJson = (await custRes.json()) as {
                data?: { customer_code?: string; id?: number };
              };
              if (custJson.data?.customer_code) {
                custCode = custJson.data.customer_code;
                paystackCustomerCodeByUid.set(uid, custCode);
              }
            }
          }

          if (custCode) {
            const txRes = await fetch(
              `https://api.paystack.co/transaction?customer=${encodeURIComponent(custCode)}&status=success&perPage=10`,
              {
                headers: { Authorization: `Bearer ${paystackSecret}` },
                signal: AbortSignal.timeout(6000),
              }
            );
            if (txRes.ok) {
              const txJson = (await txRes.json()) as {
                status?: boolean;
                data?: Array<{
                  reference?: string;
                  amount?: number;
                  channel?: string;
                  paid_at?: string;
                  authorization?: {
                    channel?: string;
                    receiver_bank_account_number?: string;
                    receiver_bank?: string;
                    sender_name?: string;
                  };
                }>;
              };
              for (const item of txJson.data || []) {
                const ch = item.channel || item.authorization?.channel || '';
                if (
                  (ch === 'dedicated_nuban' || ch === 'bank_transfer') &&
                  item.reference &&
                  typeof item.amount === 'number' &&
                  item.amount > 0
                ) {
                  recordVirtualDepositForUid(uid, {
                    reference: item.reference,
                    amount: Math.round((item.amount / 100) * 100) / 100,
                    bankName: item.authorization?.receiver_bank || 'Verified Virtual Account',
                    accountNumber: item.authorization?.receiver_bank_account_number || 'Dedicated Account',
                    senderName: item.authorization?.sender_name,
                    settledAt: item.paid_at || new Date().toISOString(),
                  });
                }
              }
            }
          }
        } catch {
          // Non-fatal; webhook records still apply
        }
      }
    }

    const monnifyCfg = getMonnifyConfig();
    if (monnifyCfg.configured) {
      const lastMonnifyPoll = monnifyLastPollByUid.get(uid) || 0;
      if (Date.now() - lastMonnifyPoll >= 8000) {
        monnifyLastPollByUid.set(uid, Date.now());
        try {
          const token = await getMonnifyAccessToken(monnifyCfg);
          if (token) {
            const accountReference = `BBD-${uid}`.slice(0, 64);
            const mnfRes = await fetch(
              `${monnifyCfg.baseUrl}/api/v1/bank-transfer/reserved-accounts/transactions?accountReference=${encodeURIComponent(accountReference)}&page=0&size=10`,
              {
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(6000),
              }
            );
            if (mnfRes.ok) {
              const mnfJson = (await mnfRes.json()) as {
                requestSuccessful?: boolean;
                responseBody?: {
                  content?: Array<{
                    transactionReference?: string;
                    paymentReference?: string;
                    amountPaid?: number;
                    paymentStatus?: string;
                    paidOn?: string;
                    customerName?: string;
                    paymentMethod?: string;
                    accountDetails?: { accountNumber?: string; bankName?: string };
                  }>;
                };
              };
              for (const item of mnfJson.responseBody?.content || []) {
                const status = String(item.paymentStatus || '').toUpperCase();
                if (
                  status === 'PAID' &&
                  typeof item.amountPaid === 'number' &&
                  item.amountPaid > 0
                ) {
                  const ref = item.transactionReference || item.paymentReference;
                  if (ref) {
                    recordVirtualDepositForUid(uid, {
                      reference: ref,
                      amount: item.amountPaid,
                      bankName: item.accountDetails?.bankName || 'Monnify Virtual Account',
                      accountNumber: item.accountDetails?.accountNumber || 'Dedicated Account',
                      senderName: item.customerName,
                      settledAt: item.paidOn || new Date().toISOString(),
                    });
                  }
                }
              }
            }
          }
        } catch {
          // Non-fatal; Monnify webhook still applies
        }
      }
    }

    const deposits = settledDepositsByUid.get(uid) || [];
    res.json({ deposits });
  });

  // Acknowledge Credited Virtual Deposits so they are not re-credited
  app.post('/api/payments/virtual-deposits/ack', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const { references } = (req.body || {}) as { references?: unknown };
    if (!Array.isArray(references)) {
      res.status(400).json({ error: 'references array is required.' });
      return;
    }

    const cleanRefs = references.filter((r): r is string => typeof r === 'string' && r.trim().length > 0);
    let ackSet = acknowledgedRefsByUid.get(uid);
    if (!ackSet) {
      ackSet = new Set<string>();
      acknowledgedRefsByUid.set(uid, ackSet);
    }
    for (const ref of cleanRefs) {
      ackSet.add(ref);
    }

    const remaining = (settledDepositsByUid.get(uid) || []).filter((d) => !ackSet!.has(d.reference));
    settledDepositsByUid.set(uid, remaining);
    res.json({ acknowledged: cleanRefs.length });
  });

  // Initialize / Verify Paystack Payment
  app.post('/api/payments/initialize', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const { amount, method } = req.body as { amount?: number; method?: string };
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 100 || amount > 1000000) {
      res.status(400).json({ error: 'Funding amount must be between ₦100 and ₦1,000,000.' });
      return;
    }

    const paystackSecret = getPaystackSecret();
    const reference = makeReference('FND');

    if (paystackSecret && method === 'Card Checkout' && req.authUser?.email) {
      try {
        const psResp = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paystackSecret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: req.authUser.email,
            amount: Math.round(amount * 100),
            reference,
          }),
        });
        const psData = (await psResp.json()) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        };
        if (psData.status && psData.data?.reference) {
          paystackCheckoutRefs.add(psData.data.reference);
          res.json({
            reference: psData.data.reference,
            authorizationUrl: psData.data.authorization_url,
            status: 'pending',
            source: 'paystack',
          });
          return;
        }
        res.status(400).json({ error: psData.message || 'Paystack initialization failed.' });
        return;
      } catch {
        res.status(502).json({ error: 'Paystack gateway unreachable.' });
        return;
      }
    }

    res.json({
      reference,
      status: 'pending',
      source: 'sandbox',
    });
  });

  app.post('/api/payments/verify', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const { reference, accountNumber, amount, paymentMethod } = req.body as {
      reference?: string;
      accountNumber?: string;
      amount?: number;
      paymentMethod?: string;
    };
    if (!reference || typeof reference !== 'string') {
      res.status(400).json({ error: 'Payment reference is required.' });
      return;
    }

    // Check if a verified webhook deposit already arrived for this user matching account/amount
    const userDeposits = settledDepositsByUid.get(uid) || [];
    const matchedDeposit = userDeposits.find(
      (d) =>
        d.reference === reference ||
        (accountNumber &&
          d.accountNumber === accountNumber &&
          typeof amount === 'number' &&
          Math.abs(d.amount - amount) < 1)
    );
    if (matchedDeposit) {
      let ackSet = acknowledgedRefsByUid.get(uid);
      if (!ackSet) {
        ackSet = new Set<string>();
        acknowledgedRefsByUid.set(uid, ackSet);
      }
      ackSet.add(matchedDeposit.reference);
      settledDepositsByUid.set(
        uid,
        userDeposits.filter((d) => d.reference !== matchedDeposit.reference)
      );
      res.json({
        status: 'success',
        amountNaira: matchedDeposit.amount,
        matchedReference: matchedDeposit.reference,
        source: 'virtual_account',
      });
      return;
    }

    const paystackSecret = getPaystackSecret();
    const userAccounts = userVirtualAccountsStore.get(uid) || [];
    const targetIsLiveVirtualAccount = Boolean(
      accountNumber &&
        userAccounts.some(
          (a) =>
            a.accountNumber === accountNumber &&
            (a.source === 'paystack' || a.source === 'monnify')
        )
    );

    if (
      paystackSecret &&
      (paymentMethod === 'Card Checkout' || paystackCheckoutRefs.has(reference)) &&
      reference.startsWith('FND-')
    ) {
      try {
        const psResp = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${paystackSecret}` },
          }
        );
        const psData = (await psResp.json()) as {
          status?: boolean;
          data?: { status?: string; amount?: number; channel?: string };
        };
        if (psData.status && psData.data?.status === 'success') {
          paystackCheckoutRefs.delete(reference);
          res.json({
            status: 'success',
            amountNaira: (psData.data.amount || 0) / 100,
            source: 'paystack',
          });
          return;
        }
        if (psData.data?.status === 'failed' || psData.data?.status === 'reversed') {
          paystackCheckoutRefs.delete(reference);
          res.json({ status: 'failed', source: 'paystack' });
          return;
        }
        res.json({ status: 'pending', source: 'paystack' });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to verify payment with Paystack.' });
        return;
      }
    }

    if (targetIsLiveVirtualAccount) {
      res.json({ status: 'pending', source: 'virtual_account' });
      return;
    }

    res.json({ status: 'success', source: 'sandbox' });
  });

  // Frontend Serving (Vite middleware in dev, static dist/ in production)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Babadata server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
