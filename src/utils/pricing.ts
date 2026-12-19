import { DataPlan, DataPlanCategory, NetworkId } from '../types/vtu';
import type { MeledataPlanItem } from '../services/vtuApi';

export const DEFAULT_MARGIN_PERCENT = 11.33;

/**
 * Calculates customer selling price from wholesale reseller cost using a percentage markup.
 * Result is clamped to Firestore security rule bounds (₦10 – ₦500,000).
 */
export function calculateSellingPrice(
  resellerPrice: number,
  marginPercent: number = DEFAULT_MARGIN_PERCENT
): number {
  const safeCost = Math.max(1, Number.isFinite(resellerPrice) ? resellerPrice : 1);
  const safeMargin = Math.min(500, Math.max(0, Number.isFinite(marginPercent) ? marginPercent : 0));
  const raw = Math.round(safeCost * (1 + safeMargin / 100));
  return Math.min(500000, Math.max(10, raw));
}

/**
 * Calculates effective markup percentage from wholesale cost and selling price.
 */
export function calculateMarginPercent(resellerPrice: number, sellingPrice: number): number {
  if (!Number.isFinite(resellerPrice) || resellerPrice <= 0) return 0;
  return Math.round(((sellingPrice - resellerPrice) / resellerPrice) * 10000) / 100;
}

/**
 * Applies a uniform markup percentage across all plans in the catalog.
 */
export function applyMarginToPlans(
  plans: DataPlan[],
  marginPercent: number = DEFAULT_MARGIN_PERCENT
): DataPlan[] {
  return plans.map((plan) => ({
    ...plan,
    sellingPrice: calculateSellingPrice(plan.resellerPrice, marginPercent),
  }));
}

function sanitizePlanId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || `plan-${Date.now()}`).slice(0, 120);
}

function parseNetworkId(rawNetwork: unknown, textHint: string): NetworkId {
  const n = String(rawNetwork ?? '').trim().toLowerCase();
  if (n === '4' || n.includes('airtel')) return NetworkId.AIRTEL;
  if (n === '2' || n.includes('glo')) return NetworkId.GLO;
  if (n === '3' || n.includes('9mob') || n.includes('etisalat') || n.includes('t2')) {
    return NetworkId.NINE_MOBILE;
  }
  if (n === '1' || n.includes('mtn')) return NetworkId.MTN;

  const t = textHint.toLowerCase();
  if (t.includes('airtel')) return NetworkId.AIRTEL;
  if (t.includes('glo')) return NetworkId.GLO;
  if (t.includes('9mob') || t.includes('etisalat')) return NetworkId.NINE_MOBILE;
  return NetworkId.MTN;
}

function parseCategory(rawType: unknown, textHint: string): DataPlanCategory {
  const combined = `${String(rawType ?? '')} ${textHint}`.toLowerCase();
  if (combined.includes('sme')) return DataPlanCategory.SME;
  if (combined.includes('corp') || combined.includes('cg')) return DataPlanCategory.CORPORATE;
  if (combined.includes('gift')) return DataPlanCategory.GIFTING;
  if (combined.includes('daily') || combined.includes('1 day') || combined.includes('2 day')) {
    return DataPlanCategory.DAILY;
  }
  if (combined.includes('week') || combined.includes('7 day') || combined.includes('14 day')) {
    return DataPlanCategory.WEEKLY;
  }
  return DataPlanCategory.MONTHLY;
}

function extractSize(textHint: string): string {
  const match = textHint.match(/(\d+(?:\.\d+)?)\s*(TB|GB|MB)/i);
  if (match) {
    return `${match[1]}${match[2].toUpperCase()}`.slice(0, 24);
  }
  const fallback = textHint.trim().slice(0, 24);
  return fallback.length >= 2 ? fallback : '1GB';
}

function extractValidity(rawValidity: unknown, textHint: string, category: DataPlanCategory): string {
  const direct = String(rawValidity ?? '').trim();
  if (direct.length >= 2) return direct.slice(0, 24);

  const match = textHint.match(/(\d+\s*(?:days?|weeks?|months?|hrs?|hours?))/i);
  if (match) {
    const val = match[1].replace(/\b\w/g, (c) => c.toUpperCase());
    return val.slice(0, 24);
  }

  if (category === DataPlanCategory.DAILY) return '1 Day';
  if (category === DataPlanCategory.WEEKLY) return '7 Days';
  return '30 Days';
}

function parseNumeric(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    return cleaned ? Number(cleaned) : 0;
  }
  return 0;
}

export interface MeledataSyncResult {
  mergedPlans: DataPlan[];
  changedPlans: DataPlan[];
  matchedCount: number;
  addedCount: number;
}

/**
 * Merges live MeleData plans into the Babadata catalog:
 * - Maps providerPlanId accurately (supporting numeric or string IDs & numeric network codes)
 * - Updates resellerPrice from MeleData cost when available
 * - Positions every matched, added, and existing plan at the target margin percentage
 */
export function syncMeledataPlansWithMargin(
  meledataPlans: MeledataPlanItem[],
  existingPlans: DataPlan[],
  marginPercent: number = DEFAULT_MARGIN_PERCENT
): MeledataSyncResult {
  const mergedMap = new Map<string, DataPlan>();
  for (const plan of existingPlans) {
    mergedMap.set(plan.id, {
      ...plan,
      sellingPrice: calculateSellingPrice(plan.resellerPrice, marginPercent),
    });
  }

  const changedIds = new Set<string>(existingPlans.map((p) => p.id));
  let matchedCount = 0;
  let addedCount = 0;

  for (const mp of meledataPlans) {
    const providerId = Math.floor(parseNumeric(mp.id));
    if (!Number.isFinite(providerId) || providerId < 1 || providerId > 1000000) {
      continue;
    }

    const planText = `${String(mp.name || '')} ${String(mp.plan || '')} ${String(mp.type || '')}`.trim();
    const network = parseNetworkId(mp.network, planText);
    const category = parseCategory(mp.type, planText);
    const size = extractSize(`${String(mp.name || '')} ${String(mp.plan || '')}`);
    const validity = extractValidity(mp.validity, planText, category);
    const rawCost = Math.round(parseNumeric(mp.amount ?? mp.price));

    // Match by providerPlanId first, else exact network + normalized size + category
    const currentList = Array.from(mergedMap.values());
    let matched = currentList.find((dp) => dp.providerPlanId === providerId);
    if (!matched) {
      matched = currentList.find(
        (dp) =>
          dp.network === network &&
          dp.size.trim().toLowerCase() === size.toLowerCase() &&
          dp.category === category
      );
    }

    if (matched) {
      const nextReseller =
        rawCost >= 1 && rawCost <= 500000 ? rawCost : Math.max(1, matched.resellerPrice);
      const updated: DataPlan = {
        ...matched,
        providerPlanId: providerId,
        resellerPrice: nextReseller,
        sellingPrice: calculateSellingPrice(nextReseller, marginPercent),
      };
      mergedMap.set(matched.id, updated);
      changedIds.add(matched.id);
      matchedCount++;
    } else if (rawCost >= 1 && rawCost <= 500000) {
      const newId = sanitizePlanId(`${network}-${category}-${size}-${providerId}`);
      const newPlan: DataPlan = {
        id: newId,
        network,
        category,
        size,
        validity,
        resellerPrice: rawCost,
        sellingPrice: calculateSellingPrice(rawCost, marginPercent),
        active: true,
        providerPlanId: providerId,
      };
      mergedMap.set(newId, newPlan);
      changedIds.add(newId);
      addedCount++;
    }
  }

  const mergedPlans = Array.from(mergedMap.values());
  const changedPlans = mergedPlans.filter((p) => changedIds.has(p.id));

  return {
    mergedPlans,
    changedPlans,
    matchedCount,
    addedCount,
  };
}
