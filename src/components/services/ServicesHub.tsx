import React from 'react';
import {
  ChevronRight,
  GraduationCap,
  Smartphone,
  Trophy,
  Tv,
  Users,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import { ActiveRoute } from '../../types/vtu';

interface ServicesHubProps {
  onNavigate: (route: ActiveRoute) => void;
}

export const ServicesHub: React.FC<ServicesHubProps> = ({ onNavigate }) => {
  const services = [
    {
      title: 'Buy Airtime',
      desc: 'MTN, Airtel, Glo & 9mobile VTU with auto-detect',
      icon: Smartphone,
      tone: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
      route: { view: 'airtime' } as ActiveRoute,
    },
    {
      title: 'Buy Data Bundles',
      desc: 'SME, Corporate, Gifting, Daily, Weekly & Monthly plans',
      icon: Wifi,
      tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
      route: { view: 'data' } as ActiveRoute,
    },
    {
      title: 'Cable TV',
      desc: 'DStv, GOtv & StarTimes with instant smartcard check',
      icon: Tv,
      tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
      route: { view: 'cable' } as ActiveRoute,
    },
    {
      title: 'Electricity Bills',
      desc: 'IKEDC, EKEDC, AEDC, IBEDC, EEDC & instant prepaid tokens',
      icon: Zap,
      tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
      route: { view: 'electricity' } as ActiveRoute,
    },
    {
      title: 'Education Pins',
      desc: 'Instant WAEC Result Checker, NECO & JAMB e-PINs',
      icon: GraduationCap,
      tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
      route: { view: 'education' } as ActiveRoute,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          All Services
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Select a utility or telecom service to pay straight from your wallet.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {services.map((svc) => {
          const Icon = svc.icon;
          return (
            <button
              key={svc.title}
              type="button"
              onClick={() => onNavigate(svc.route)}
              className="w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 p-4 flex items-center justify-between gap-4 text-left active:scale-[0.99] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${svc.tone}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {svc.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {svc.desc}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'fund-wallet' })}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 p-4 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Fund Wallet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Bank transfer or card top-up</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'beneficiaries' })}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 p-4 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Saved Beneficiaries</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Frequent lines, smartcards &amp; meters</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
};
