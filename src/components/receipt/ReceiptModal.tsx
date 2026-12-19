import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Download,
  Flag,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Transaction, TxStatus } from '../../types/vtu';
import { formatDateTime, formatNaira } from '../../utils/format';
import { shareOrDownloadReceiptPng } from '../../utils/receiptExport';
import { checkTransactionStatus } from '../../services/vtuApi';

interface ReceiptModalProps {
  transaction: Transaction | null;
  walletBalance: number;
  isOffline: boolean;
  onClose: () => void;
  onTransactionUpdated: (tx: Transaction, balanceDelta: number) => void;
  onReportSubmitted: (txId: string, note: string) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  walletBalance,
  isOffline,
  onClose,
  onTransactionUpdated,
  onReportSubmitted,
}) => {
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState('');

  if (!transaction) return null;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore fallback
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    setCheckError('');
    try {
      const { updatedTx, balanceDelta } = await checkTransactionStatus(
        transaction,
        walletBalance,
        isOffline
      );
      onTransactionUpdated(updatedTx, balanceDelta);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Unable to reach provider.');
    } finally {
      setChecking(false);
    }
  };

  const handleShareImage = async () => {
    setExporting(true);
    setExportStatus('');
    try {
      const outcome = await shareOrDownloadReceiptPng(transaction);
      setExportStatus(outcome === 'shared' ? 'Receipt shared' : 'Receipt image saved');
      setTimeout(() => setExportStatus(''), 2500);
    } catch {
      setExportStatus('Could not export image');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportNote.trim()) return;
    onReportSubmitted(transaction.id, reportNote.trim());
    setReportNote('');
    setReportOpen(false);
  };

  const isSuccess = transaction.status === TxStatus.SUCCESS;
  const isPending = transaction.status === TxStatus.PENDING;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div
        id="printable-receipt"
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h2 id="receipt-title" className="text-base font-extrabold text-slate-900 dark:text-white">
            Transaction Receipt
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 print:hidden"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable receipt body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Status Hero */}
          <div className="text-center space-y-2">
            {isSuccess ? (
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center animate-check-pop">
                <svg className="w-8 h-8 text-emerald-600 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 13l4 4L19 7" className="animate-check-draw" />
                </svg>
              </div>
            ) : isPending ? (
              <div className="w-16 h-16 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/70 flex items-center justify-center">
                <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400" />
              </div>
            ) : (
              <div className="w-16 h-16 mx-auto rounded-full bg-red-100 dark:bg-red-950/70 flex items-center justify-center">
                <XCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
              </div>
            )}

            <p
              className={`text-xs font-extrabold uppercase tracking-wider ${
                isSuccess
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isPending
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {isSuccess ? 'Successful' : isPending ? 'Pending Delivery' : 'Transaction Failed'}
            </p>

            <p className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatNaira(transaction.amount)}
            </p>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {transaction.title}
            </p>
          </div>

          {/* Pending honest notice & Check status CTA */}
          {isPending && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-4 space-y-3">
              <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                <strong>Pending means not yet delivered.</strong> We are awaiting final confirmation from {transaction.providerLabel}.
              </p>
              <button
                type="button"
                disabled={checking}
                onClick={handleCheckStatus}
                className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-2 print:hidden"
              >
                {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>{checking ? 'Checking provider status...' : 'Check status'}</span>
              </button>
              {checkError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">{checkError}</p>
              )}
            </div>
          )}

          {/* Failed auto-refund info */}
          {transaction.status === TxStatus.FAILED && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 p-4 flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900 dark:text-red-200 space-y-1">
                <p className="font-bold">
                  {transaction.autoRefunded ? 'Automatic Wallet Refund Completed' : 'Purchase Failed'}
                </p>
                <p className="leading-relaxed">
                  {transaction.refundReason ||
                    `Your ${formatNaira(transaction.amount)} debit was automatically reversed to your Babadata wallet.`}
                </p>
              </div>
            </div>
          )}

          {/* Electricity Token or Education PIN */}
          {(transaction.token || transaction.eduPin) && (
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 p-4 space-y-2">
              <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                {transaction.token ? 'Prepaid Meter Token' : 'Examination PIN'}
              </p>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-lg font-extrabold font-mono-tabular text-[#0B1F4B] dark:text-white tracking-wide">
                    {transaction.token || transaction.eduPin}
                  </p>
                  {transaction.units && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Units: {transaction.units}
                    </p>
                  )}
                  {transaction.eduSerial && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-mono-tabular">
                      Serial: {transaction.eduSerial}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => copyText('token', transaction.token || transaction.eduPin || '')}
                  className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 print:hidden"
                >
                  {copiedKey === 'token' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKey === 'token' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Details Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 px-4 text-sm">
            <DetailRow label="Provider" value={transaction.providerLabel} />
            <DetailRow label="Recipient" value={transaction.recipient} mono />
            {transaction.customerName && (
              <DetailRow label="Customer Name" value={transaction.customerName} />
            )}
            <DetailRow label="Payment Method" value={transaction.paymentMethod} />
            <DetailRow label="Fee" value={formatNaira(transaction.fee)} />
            <DetailRow
              label="Reference"
              value={transaction.reference}
              mono
              onCopy={() => copyText('ref', transaction.reference)}
              copied={copiedKey === 'ref'}
            />
            <DetailRow label="Date & Time" value={formatDateTime(transaction.createdAt)} />
            <DetailRow label="Balance After" value={formatNaira(transaction.balanceAfter, true)} />
          </div>

          {/* Share / PDF actions */}
          <div className="grid grid-cols-2 gap-2.5 print:hidden">
            <button
              type="button"
              disabled={exporting}
              onClick={handleShareImage}
              className="min-h-[46px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>Share / Save PNG</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Print / PDF</span>
            </button>
          </div>

          {exportStatus && (
            <p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {exportStatus}
            </p>
          )}

          {/* Report a problem */}
          <div className="print:hidden">
            {transaction.issueReported ? (
              <div className="rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 text-center font-medium">
                Support ticket logged for {transaction.reference}. Our team replies within 10 minutes.
              </div>
            ) : !reportOpen ? (
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="w-full min-h-[44px] rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report a problem with this transaction</span>
              </button>
            ) : (
              <form onSubmit={handleSubmitReport} className="space-y-2.5 pt-1">
                <textarea
                  rows={2}
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="Describe the issue (e.g. data not received after 5 mins)..."
                  className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] rounded-xl bg-[#0B1F4B] dark:bg-blue-600 text-white text-xs font-bold"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Babadata never asks for your PIN or password.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const DetailRow: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  onCopy?: () => void;
  copied?: boolean;
}> = ({ label, value, mono, onCopy, copied }) => (
  <div className="flex items-center justify-between py-3 gap-4">
    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
    <div className="flex items-center gap-1.5 min-w-0">
      <span
        className={`text-xs font-semibold text-slate-900 dark:text-slate-100 truncate ${
          mono ? 'font-mono-tabular' : ''
        }`}
      >
        {value}
      </span>
      {onCopy && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="text-blue-600 dark:text-blue-400 p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-950 print:hidden"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  </div>
);
