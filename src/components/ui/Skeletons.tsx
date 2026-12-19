import React from 'react';

export const TransactionSkeletonList: React.FC<{ count?: number }> = ({ count = 4 }) => {
  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center justify-between py-3.5 px-4 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="w-36 h-3.5 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="w-24 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          </div>
          <div className="space-y-2 text-right">
            <div className="w-16 h-3.5 rounded bg-slate-200 dark:bg-slate-800 ml-auto" />
            <div className="w-12 h-3 rounded bg-slate-100 dark:bg-slate-800/60 ml-auto" />
          </div>
        </div>
      ))}
    </div>
  );
};

export const DataPlanSkeletonGrid: React.FC<{ count?: number }> = ({ count = 6 }) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 animate-pulse"
        >
          <div className="w-14 h-5 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="w-20 h-3 rounded bg-slate-100 dark:bg-slate-800/70" />
          <div className="w-16 h-4 rounded bg-slate-200 dark:bg-slate-800 pt-1" />
        </div>
      ))}
    </div>
  );
};
