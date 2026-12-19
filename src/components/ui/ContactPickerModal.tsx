import React, { useState } from 'react';
import { Search, UserRound, X } from 'lucide-react';
import { Beneficiary } from '../../types/vtu';
import { SAMPLE_CONTACTS } from '../../data/mockData';
import { formatPhoneDisplay } from '../../utils/format';

interface ContactPickerModalProps {
  open: boolean;
  type: 'phone' | 'smartcard' | 'meter';
  beneficiaries: Beneficiary[];
  onClose: () => void;
  onSelect: (value: string, provider?: string) => void;
}

export const ContactPickerModal: React.FC<ContactPickerModalProps> = ({
  open,
  type,
  beneficiaries,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const matchingBeneficiaries = beneficiaries
    .filter((b) => b.type === type)
    .filter(
      (b) =>
        b.label.toLowerCase().includes(query.toLowerCase()) ||
        b.value.toLowerCase().includes(query.toLowerCase())
    );

  const matchingContacts =
    type === 'phone'
      ? SAMPLE_CONTACTS.filter(
          (c) =>
            c.name.toLowerCase().includes(query.toLowerCase()) ||
            c.phone.includes(query)
        )
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {type === 'phone'
              ? 'Select Contact or Beneficiary'
              : type === 'smartcard'
                ? 'Saved Smartcards'
                : 'Saved Meters'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or number..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>

          {matchingBeneficiaries.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Saved Beneficiaries
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
                {matchingBeneficiaries.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onSelect(b.value, b.provider);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[56px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <UserRound className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {b.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {type === 'phone' ? formatPhoneDisplay(b.value) : b.value} · {b.provider.toUpperCase()}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingContacts.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Phone Contacts
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
                {matchingContacts.map((c) => (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => {
                      onSelect(c.phone);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[54px]"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {c.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {formatPhoneDisplay(c.phone)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingBeneficiaries.length === 0 && matchingContacts.length === 0 && (
            <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-6">
              No saved entries match &ldquo;{query}&rdquo;.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
