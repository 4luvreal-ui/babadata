import React, { useState } from 'react';
import { ArrowLeft, GraduationCap } from 'lucide-react';
import { ServiceType, Transaction, UserAccount } from '../../types/vtu';
import {
  purchaseEducationPin,
} from '../../services/vtuApi';
import {
  findRecentDuplicateTransaction,
  formatNaira,
  isValidNigerianPhone,
  normalizeNigerianPhone,
} from '../../utils/format';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PinModal } from '../ui/PinModal';

interface OtherServicesScreenProps {
  user: UserAccount;
  walletBalance: number;
  transactions: Transaction[];
  isOffline: boolean;
  onBack: () => void;
  onTransactionCreated: (tx: Transaction) => void;
}

const EXAMS = [
  { id: 'waec', name: 'WAEC Result Checker PIN', price: 3800 },
  { id: 'neco', name: 'NECO Result Token', price: 1400 },
  { id: 'jamb', name: 'JAMB UTME e-PIN', price: 7700 },
];

export const OtherServicesScreen: React.FC<OtherServicesScreenProps> = ({
  user,
  walletBalance,
  transactions,
  isOffline,
  onBack,
  onTransactionCreated,
}) => {
  const [examId, setExamId] = useState(EXAMS[0].id);
  const [quantity, setQuantity] = useState(1);
  const [eduPhone, setEduPhone] = useState(user.phone);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedExam = EXAMS.find((e) => e.id === examId) || EXAMS[0];
  const payableAmount = selectedExam.price * quantity;

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidNigerianPhone(eduPhone)) {
      setError('Enter a valid 11-digit Nigerian phone number to receive the PIN.');
      return;
    }
    setConfirmOpen(true);
  };

  const executePurchase = async () => {
    setLoading(true);
    setError('');
    try {
      const tx = await purchaseEducationPin({
        examName: selectedExam.name,
        phone: eduPhone,
        quantity,
        unitPrice: selectedExam.price,
        currentBalance: walletBalance,
        isOffline,
      });
      setPinOpen(false);
      onTransactionCreated(tx);
    } catch (err) {
      setPinOpen(false);
      setError(err instanceof Error ? err.message : 'Transaction failed.');
    } finally {
      setLoading(false);
    }
  };

  const duplicateTx = findRecentDuplicateTransaction(
    transactions,
    ServiceType.EDUCATION,
    eduPhone,
    payableAmount
  );

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Education Pins
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Balance: {formatNaira(walletBalance)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleReview}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Select Examination PIN
          </label>
          {EXAMS.map((exam) => (
            <button
              key={exam.id}
              type="button"
              onClick={() => setExamId(exam.id)}
              className={`w-full rounded-2xl border p-4 flex items-center justify-between text-left transition-all ${
                examId === exam.id
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {exam.name}
                </span>
              </div>
              <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                {formatNaira(exam.price)}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Quantity
            </label>
            <select
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            >
              {[1, 2, 3, 5].map((q) => (
                <option key={q} value={q}>
                  {q} {q === 1 ? 'PIN' : 'PINs'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Phone Number (for SMS delivery)
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={eduPhone}
              onChange={(e) => setEduPhone(normalizeNigerianPhone(e.target.value))}
              className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {error && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-all"
        >
          Review Payment · {formatNaira(payableAmount)}
        </button>
      </form>

      <ConfirmSheet
        open={confirmOpen}
        title="Confirm Education PIN"
        amount={payableAmount}
        walletBalance={walletBalance}
        duplicateTx={duplicateTx}
        rows={[
          { label: 'Exam', value: selectedExam.name, highlight: true },
          { label: 'Quantity', value: `${quantity}` },
          { label: 'Recipient Phone', value: eduPhone },
          { label: 'Service Fee', value: '₦0' },
        ]}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          setPinOpen(true);
        }}
      />

      <PinModal
        open={pinOpen}
        amount={payableAmount}
        actionLabel={selectedExam.name}
        pinHash={user.pinHash}
        pinSalt={user.pinSalt}
        biometricEnabled={user.biometricEnabled}
        loading={loading}
        onClose={() => setPinOpen(false)}
        onAuthorized={executePurchase}
      />
    </div>
  );
};
