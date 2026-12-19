import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Beneficiary,
  DataPlan,
  NotificationItem,
  ServiceType,
  Transaction,
  TxStatus,
  UserAccount,
} from '../types/vtu';
import { INITIAL_DATA_PLANS } from '../data/mockData';
import { createSalt, hashPin } from '../utils/format';

const ADMIN_BOOTSTRAP_EMAIL = '4luvreal@gmail.com';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function generateDeterministicVirtualAccount(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = String(hash).padStart(8, '0').slice(0, 8);
  return `82${suffix}`;
}

export async function checkIsAdminUser(fbUser: FirebaseUser): Promise<boolean> {
  if (!fbUser.emailVerified) return false;
  const email = (fbUser.email || '').toLowerCase();
  if (email === ADMIN_BOOTSTRAP_EMAIL) {
    try {
      await setDoc(doc(db, 'admins', fbUser.uid), {
        uid: fbUser.uid,
        email: fbUser.email,
        createdAt: serverTimestamp(),
      }, { merge: true });
    } catch {
      // Ignore if rules temporarily block before admin sync
    }
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function loadOrCreateUserProfile(
  fbUser: FirebaseUser
): Promise<UserAccount> {
  const path = `users/${fbUser.uid}`;
  const ref = doc(db, 'users', fbUser.uid);

  let isAdmin = false;
  try {
    isAdmin = await checkIsAdminUser(fbUser);
  } catch {
    isAdmin = fbUser.email === ADMIN_BOOTSTRAP_EMAIL && fbUser.emailVerified;
  }

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: fbUser.uid,
        fullName: String(data.fullName || fbUser.displayName || 'Babadata User'),
        phone: String(data.phone || ''),
        email: String(data.email || fbUser.email || ''),
        pinHash: String(data.pinHash || ''),
        pinSalt: String(data.pinSalt || ''),
        biometricEnabled: Boolean(data.biometricEnabled),
        virtualAccountNumber: String(
          data.virtualAccountNumber || generateDeterministicVirtualAccount(fbUser.uid)
        ),
        virtualBankName: String(data.virtualBankName || 'Wema Bank'),
        virtualAccountName: String(
          data.virtualAccountName || `Babadata / ${data.fullName || fbUser.displayName || 'User'}`
        ),
        referralCode: String(data.referralCode || `BABA-${fbUser.uid.slice(0, 5).toUpperCase()}`),
        referralBonus: Number(data.referralBonus || 0),
        notifyTransactions: Boolean(data.notifyTransactions),
        notifyPromos: Boolean(data.notifyPromos),
        isAdmin,
        walletBalance: Number(data.walletBalance || 0),
      } as UserAccount & { walletBalance: number };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const displayName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Babadata User').slice(0, 80);
  const email = (fbUser.email || `${fbUser.uid}@babadata.ng`).slice(0, 120);
  const defaultSalt = createSalt();
  // Default initial PIN "1234" (hashed immediately, user can change anytime in Profile)
  const defaultHash = hashPin('1234', defaultSalt);
  const virtualAcct = generateDeterministicVirtualAccount(fbUser.uid);
  const referralCode = `BABA-${fbUser.uid.slice(0, 5).toUpperCase()}`;

  const payload = {
    uid: fbUser.uid,
    fullName: displayName,
    phone: '',
    email,
    pinHash: defaultHash,
    pinSalt: defaultSalt,
    biometricEnabled: true,
    walletBalance: 0,
    virtualAccountNumber: virtualAcct,
    virtualBankName: 'Wema Bank',
    virtualAccountName: `Babadata / ${displayName}`.slice(0, 100),
    referralCode,
    referralBonus: 0,
    notifyTransactions: true,
    notifyPromos: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    id: fbUser.uid,
    fullName: displayName,
    phone: '',
    email,
    pinHash: defaultHash,
    pinSalt: defaultSalt,
    biometricEnabled: true,
    virtualAccountNumber: virtualAcct,
    virtualBankName: 'Wema Bank',
    virtualAccountName: `Babadata / ${displayName}`.slice(0, 100),
    referralCode,
    referralBonus: 0,
    notifyTransactions: true,
    notifyPromos: true,
    isAdmin,
  };
}

export async function updateUserProfileFields(
  userId: string,
  updates: Partial<
    Pick<
      UserAccount,
      | 'fullName'
      | 'phone'
      | 'biometricEnabled'
      | 'notifyTransactions'
      | 'notifyPromos'
      | 'pinHash'
      | 'pinSalt'
      | 'virtualAccountName'
    >
  >
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserTransactions(userId: string): Promise<Transaction[]> {
  const path = `users/${userId}/transactions`;
  try {
    const q = query(
      collection(db, 'users', userId, 'transactions'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        reference: String(data.reference),
        service: data.service as ServiceType,
        title: String(data.title),
        subtitle: String(data.subtitle || ''),
        recipient: String(data.recipient),
        providerLabel: String(data.providerLabel),
        network: data.network,
        amount: Number(data.amount),
        costPrice: Number(data.costPrice),
        fee: Number(data.fee || 0),
        status: data.status as TxStatus,
        createdAt: timestampToIso(data.createdAt),
        balanceBefore: Number(data.balanceBefore || 0),
        balanceAfter: Number(data.balanceAfter || 0),
        autoRefunded: data.autoRefunded,
        refundReason: data.refundReason,
        token: data.token,
        units: data.units,
        eduPin: data.eduPin,
        eduSerial: data.eduSerial,
        customerName: data.customerName,
        paymentMethod: data.paymentMethod,
        issueReported: Boolean(data.issueReported),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Atomically records a transaction AND updates the user's walletBalance in one Firestore batch.
 */
export async function recordTransactionWithWalletUpdate(
  userId: string,
  tx: Transaction,
  newWalletBalance: number,
  isCredit: boolean
): Promise<void> {
  const batch = writeBatch(db);
  const txRef = doc(db, 'users', userId, 'transactions', tx.id);
  const userRef = doc(db, 'users', userId);

  const txDoc: Record<string, unknown> = {
    id: tx.id,
    userId,
    reference: tx.reference.slice(0, 48),
    service: tx.service,
    title: tx.title.slice(0, 120),
    subtitle: tx.subtitle.slice(0, 160),
    recipient: tx.recipient.slice(0, 64),
    providerLabel: tx.providerLabel.slice(0, 80),
    amount: tx.amount,
    costPrice: tx.costPrice,
    fee: tx.fee,
    status: tx.status,
    createdAt: serverTimestamp(),
    balanceBefore: tx.balanceBefore,
    balanceAfter: tx.balanceAfter,
    paymentMethod: tx.paymentMethod,
  };
  if (tx.network) txDoc.network = tx.network;
  if (tx.autoRefunded !== undefined) txDoc.autoRefunded = tx.autoRefunded;
  if (tx.refundReason) txDoc.refundReason = tx.refundReason.slice(0, 240);
  if (tx.token) txDoc.token = tx.token.slice(0, 64);
  if (tx.units) txDoc.units = tx.units.slice(0, 32);
  if (tx.eduPin) txDoc.eduPin = tx.eduPin.slice(0, 64);
  if (tx.eduSerial) txDoc.eduSerial = tx.eduSerial.slice(0, 64);
  if (tx.customerName) txDoc.customerName = tx.customerName.slice(0, 100);

  batch.set(txRef, txDoc);

  if (isCredit) {
    batch.update(userRef, {
      walletBalance: newWalletBalance,
      lastCreditTxId: tx.id,
      updatedAt: serverTimestamp(),
    });
  } else if (tx.service !== ServiceType.WALLET_FUND && tx.status !== TxStatus.FAILED) {
    batch.update(userRef, {
      walletBalance: newWalletBalance,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/transactions/${tx.id}`);
  }
}

export async function resolvePendingTransactionInFirestore(
  userId: string,
  updatedTx: Transaction,
  newWalletBalance: number,
  balanceDelta: number
): Promise<void> {
  const batch = writeBatch(db);
  const txRef = doc(db, 'users', userId, 'transactions', updatedTx.id);
  const userRef = doc(db, 'users', userId);

  const txUpdates: Record<string, unknown> = {
    status: updatedTx.status,
    subtitle: updatedTx.subtitle.slice(0, 160),
    balanceBefore: updatedTx.balanceBefore,
    balanceAfter: updatedTx.balanceAfter,
    updatedAt: serverTimestamp(),
  };
  if (updatedTx.autoRefunded !== undefined) txUpdates.autoRefunded = updatedTx.autoRefunded;
  if (updatedTx.refundReason) txUpdates.refundReason = updatedTx.refundReason.slice(0, 240);

  batch.update(txRef, txUpdates);

  if (balanceDelta > 0) {
    batch.update(userRef, {
      walletBalance: newWalletBalance,
      lastCreditTxId: updatedTx.id,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}/transactions/${updatedTx.id}`);
  }
}

export async function submitTransactionIssueTicket(
  userId: string,
  tx: Transaction,
  message: string
): Promise<void> {
  const batch = writeBatch(db);
  const ticketId = `tkt_${Date.now()}`;
  const ticketRef = doc(db, 'supportTickets', ticketId);
  const txRef = doc(db, 'users', userId, 'transactions', tx.id);

  batch.set(ticketRef, {
    id: ticketId,
    userId,
    txId: tx.id,
    reference: tx.reference,
    message: message.slice(0, 500),
    status: 'open',
    createdAt: serverTimestamp(),
  });
  batch.update(txRef, {
    issueReported: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supportTickets/${ticketId}`);
  }
}

export async function fetchUserBeneficiaries(userId: string): Promise<Beneficiary[]> {
  const path = `users/${userId}/beneficiaries`;
  try {
    const q = query(
      collection(db, 'users', userId, 'beneficiaries'),
      where('userId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        label: String(data.label),
        type: data.type as Beneficiary['type'],
        value: String(data.value),
        provider: String(data.provider),
        lastUsedAt: timestampToIso(data.lastUsedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createBeneficiaryDoc(
  userId: string,
  ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>
): Promise<Beneficiary> {
  const id = `ben_${Date.now()}`;
  const path = `users/${userId}/beneficiaries/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'beneficiaries', id), {
      id,
      userId,
      label: ben.label.slice(0, 60),
      type: ben.type,
      value: ben.value.slice(0, 32),
      provider: ben.provider.slice(0, 24),
      lastUsedAt: serverTimestamp(),
    });
    return {
      ...ben,
      id,
      lastUsedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteBeneficiaryDoc(userId: string, benId: string): Promise<void> {
  const path = `users/${userId}/beneficiaries/${benId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'beneficiaries', benId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserNotifications(userId: string): Promise<NotificationItem[]> {
  const path = `users/${userId}/notifications`;
  try {
    const q = query(
      collection(db, 'users', userId, 'notifications'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title),
        message: String(data.message),
        type: data.type as NotificationItem['type'],
        createdAt: timestampToIso(data.createdAt),
        read: Boolean(data.read),
        txId: data.txId ? String(data.txId) : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createNotificationDoc(
  userId: string,
  notif: Omit<NotificationItem, 'id' | 'createdAt'>
): Promise<NotificationItem> {
  const id = `not_${Date.now()}`;
  const path = `users/${userId}/notifications/${id}`;
  const payload: Record<string, unknown> = {
    id,
    userId,
    title: notif.title.slice(0, 100),
    message: notif.message.slice(0, 280),
    type: notif.type,
    createdAt: serverTimestamp(),
    read: notif.read,
  };
  if (notif.txId) payload.txId = notif.txId;

  try {
    await setDoc(doc(db, 'users', userId, 'notifications', id), payload);
    return {
      ...notif,
      id,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationReadDoc(userId: string, notifId: string): Promise<void> {
  const path = `users/${userId}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchDataPlansFromFirestore(isAdmin: boolean): Promise<DataPlan[]> {
  const path = 'dataPlans';
  try {
    const snap = await getDocs(query(collection(db, 'dataPlans'), limit(250)));
    if (snap.empty) {
      await seedAllInitialDataPlans(INITIAL_DATA_PLANS);
      const refetchSnap = await getDocs(query(collection(db, 'dataPlans'), limit(250)));
      if (refetchSnap.empty) {
        return INITIAL_DATA_PLANS;
      }
      const costMap = new Map<string, number>();
      if (isAdmin) {
        try {
          const costSnap = await getDocs(query(collection(db, 'adminPlanCosts'), limit(250)));
          costSnap.docs.forEach((d) => {
            costMap.set(d.id, Number(d.data().resellerPrice || 0));
          });
        } catch {
          // ignore
        }
      }
      return refetchSnap.docs.map((d) => {
        const data = d.data();
        const fallback = INITIAL_DATA_PLANS.find((p) => p.id === d.id);
        const sellingPrice = Number(data.sellingPrice || 0);
        return {
          id: d.id,
          network: data.network,
          category: data.category,
          size: String(data.size),
          validity: String(data.validity),
          sellingPrice,
          resellerPrice: isAdmin
            ? costMap.get(d.id) ?? fallback?.resellerPrice ?? Math.round(sellingPrice * 0.9)
            : Math.round(sellingPrice * 0.9),
          active: Boolean(data.active),
          popular: Boolean(data.popular),
          providerPlanId: typeof data.providerPlanId === 'number' ? data.providerPlanId : undefined,
        } as DataPlan;
      });
    }

    const costMap = new Map<string, number>();
    if (isAdmin) {
      try {
        const costSnap = await getDocs(query(collection(db, 'adminPlanCosts'), limit(250)));
        costSnap.docs.forEach((d) => {
          costMap.set(d.id, Number(d.data().resellerPrice || 0));
        });
      } catch {
        // Ignore if not seeded yet
      }
    }

    return snap.docs.map((d) => {
      const data = d.data();
      const fallback = INITIAL_DATA_PLANS.find((p) => p.id === d.id);
      const sellingPrice = Number(data.sellingPrice || 0);
      return {
        id: d.id,
        network: data.network,
        category: data.category,
        size: String(data.size),
        validity: String(data.validity),
        sellingPrice,
        resellerPrice: isAdmin
          ? costMap.get(d.id) ?? fallback?.resellerPrice ?? Math.round(sellingPrice * 0.9)
          : Math.round(sellingPrice * 0.9),
        active: Boolean(data.active),
        popular: Boolean(data.popular),
        providerPlanId: typeof data.providerPlanId === 'number' ? data.providerPlanId : undefined,
      } as DataPlan;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedOrUpsertDataPlan(plan: DataPlan): Promise<void> {
  const batch = writeBatch(db);
  const planRef = doc(db, 'dataPlans', plan.id);
  const costRef = doc(db, 'adminPlanCosts', plan.id);

  const safeSize = (plan.size.trim() || '1GB').padEnd(2, ' ').slice(0, 24);
  const safeValidity = (plan.validity.trim() || '30 Days').padEnd(2, ' ').slice(0, 24);
  const safeSelling = Math.min(500000, Math.max(10, Math.round(plan.sellingPrice || 100)));
  const safeReseller = Math.min(500000, Math.max(1, Math.round(plan.resellerPrice || 90)));

  const planDoc: Record<string, unknown> = {
    id: plan.id,
    network: plan.network,
    category: plan.category,
    size: safeSize,
    validity: safeValidity,
    sellingPrice: safeSelling,
    active: plan.active,
  };
  if (plan.popular !== undefined) planDoc.popular = plan.popular;
  if (
    typeof plan.providerPlanId === 'number' &&
    plan.providerPlanId >= 1 &&
    plan.providerPlanId <= 1000000
  ) {
    planDoc.providerPlanId = Math.floor(plan.providerPlanId);
  }

  batch.set(planRef, planDoc);
  batch.set(costRef, {
    planId: plan.id,
    resellerPrice: safeReseller,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dataPlans/${plan.id}`);
  }
}

export async function seedAllInitialDataPlans(
  plansToSync: DataPlan[] = INITIAL_DATA_PLANS
): Promise<void> {
  const sourcePlans = plansToSync.length > 0 ? plansToSync : INITIAL_DATA_PLANS;
  const CHUNK_SIZE = 5;

  try {
    for (let i = 0; i < sourcePlans.length; i += CHUNK_SIZE) {
      const chunk = sourcePlans.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const plan of chunk) {
        const planRef = doc(db, 'dataPlans', plan.id);
        const costRef = doc(db, 'adminPlanCosts', plan.id);
        const safeSize = (plan.size.trim() || '1GB').padEnd(2, ' ').slice(0, 24);
        const safeValidity = (plan.validity.trim() || '30 Days').padEnd(2, ' ').slice(0, 24);
        const safeSelling = Math.min(500000, Math.max(10, Math.round(plan.sellingPrice || 100)));
        const safeReseller = Math.min(500000, Math.max(1, Math.round(plan.resellerPrice || 90)));

        const planDoc: Record<string, unknown> = {
          id: plan.id,
          network: plan.network,
          category: plan.category,
          size: safeSize,
          validity: safeValidity,
          sellingPrice: safeSelling,
          active: plan.active,
        };
        if (plan.popular !== undefined) planDoc.popular = plan.popular;
        if (
          typeof plan.providerPlanId === 'number' &&
          plan.providerPlanId >= 1 &&
          plan.providerPlanId <= 1000000
        ) {
          planDoc.providerPlanId = Math.floor(plan.providerPlanId);
        }

        batch.set(planRef, planDoc);
        batch.set(costRef, {
          planId: plan.id,
          resellerPrice: safeReseller,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'dataPlans');
  }
}
