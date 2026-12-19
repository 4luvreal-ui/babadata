import React, { useState } from 'react';
import { ArrowLeft, Plus, Smartphone, Trash2, Tv, Zap } from 'lucide-react';
import { ActiveRoute, Beneficiary, CableProviderId, DiscoId, NetworkId } from '../../types/vtu';
import { formatPhoneDisplay, normalizeNigerianPhone } from '../../utils/format';

interface BeneficiariesScreenProps {
  beneficiaries: Beneficiary[];
  onBack: () => void;
  onAdd: (ben: Omit<Beneficiary, 'id' | 'lastUsedAt'>) => void;
  onDelete: (id: string) => void;
  onUse: (route: ActiveRoute) => void;
}

export const BeneficiariesScreen: React.FC<BeneficiariesScreenProps> = ({
  beneficiaries,
  onBack,
  onAdd,
  onDelete,
  onUse,
}) => {
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<'phone' | 'smartcard' | 'meter'>('phone');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [provider, setProvider] = useState('mtn');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !value.trim()) return;
    onAdd({
      label: label.trim(),
      type,
      value: type === 'phone' ? normalizeNigerianPhone(value) : value.replace(/\D/g, ''),
      provider,
    });
    setLabel('');
    setValue('');
    setAdding(false);
  };

  const handleBuyAgain = (ben: Beneficiary) => {
    if (ben.type === 'phone') {
      onUse({
        view: 'data',
        prefillPhone: ben.value,
        prefillNetwork: ben.provider as NetworkId,
      });
    } else if (ben.type === 'smartcard') {
      onUse({
        view: 'cable',
        prefillSmartcard: ben.value,
        prefillProvider: ben.provider as CableProviderId,
      });
    } else {
      onUse({
        view: 'electricity',
        prefillMeter: ben.value,
        prefillDisco: ben.provider as DiscoId,
      });
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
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
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Saved Beneficiaries
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Frequent phone lines, smartcards &amp; meters
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {([
              { id: 'phone', label: 'Phone', defaultProv: 'mtn' },
              { id: 'smartcard', label: 'Cable IUC', defaultProv: 'dstv' },
              { id: 'meter', label: 'Meter', defaultProv: 'ikedc' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setType(t.id);
                  setProvider(t.defaultProv);
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold ${
                  type === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (e.g. Home Meter)"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === 'phone' ? '0803 123 4567' : 'Number'}
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
            >
              {type === 'phone' && (
                <>
                  <option value="mtn">MTN</option>
                  <option value="airtel">Airtel</option>
                  <option value="glo">Glo</option>
                  <option value="9mobile">9mobile</option>
                </>
              )}
              {type === 'smartcard' && (
                <>
                  <option value="dstv">DStv</option>
                  <option value="gotv">GOtv</option>
                  <option value="startimes">StarTimes</option>
                </>
              )}
              {type === 'meter' && (
                <>
                  <option value="ikedc">IKEDC</option>
                  <option value="ekedc">EKEDC</option>
                  <option value="aedc">AEDC</option>
                  <option value="ibedc">IBEDC</option>
                </>
              )}
            </select>

            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              Save Beneficiary
            </button>
          </div>
        </form>
      )}

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {beneficiaries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No saved beneficiaries yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Save frequent phone numbers, smartcards, or meters for one-tap top-ups.
            </p>
          </div>
        ) : (
          beneficiaries.map((ben) => {
            const Icon =
              ben.type === 'phone' ? Smartphone : ben.type === 'smartcard' ? Tv : Zap;
            return (
              <div
                key={ben.id}
                className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {ben.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {ben.type === 'phone' ? formatPhoneDisplay(ben.value) : ben.value} ·{' '}
                      {ben.provider.toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleBuyAgain(ben)}
                    className="min-h-[40px] px-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100"
                  >
                    Use
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(ben.id)}
                    aria-label={`Remove ${ben.label}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
