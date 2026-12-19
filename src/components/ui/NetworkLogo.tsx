import React from 'react';
import { CableProviderId, NetworkId, ServiceType } from '../../types/vtu';
import { Tv, Zap, Trophy, GraduationCap, Wallet, Smartphone, Wifi } from 'lucide-react';

interface NetworkLogoProps {
  network: NetworkId;
  size?: 'sm' | 'md' | 'lg';
}

export const NetworkLogo: React.FC<NetworkLogoProps> = ({ network, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-8 h-8 text-[10px]' : size === 'lg' ? 'w-12 h-12 text-xs' : 'w-10 h-10 text-[11px]';

  if (network === NetworkId.MTN) {
    return (
      <div
        className={`${dim} rounded-xl bg-[#FFCC00] flex items-center justify-center shrink-0 shadow-xs`}
        aria-label="MTN"
      >
        <div className="border-[1.5px] border-slate-950 rounded-full px-1.5 py-0.5 leading-none font-extrabold tracking-tight text-slate-950">
          MTN
        </div>
      </div>
    );
  }

  if (network === NetworkId.AIRTEL) {
    return (
      <div
        className={`${dim} rounded-xl bg-[#E11900] flex items-center justify-center shrink-0 shadow-xs`}
        aria-label="Airtel"
      >
        <span className="font-bold tracking-tight text-white lowercase">airtel</span>
      </div>
    );
  }

  if (network === NetworkId.GLO) {
    return (
      <div
        className={`${dim} rounded-xl bg-[#00A859] flex items-center justify-center shrink-0 shadow-xs`}
        aria-label="Glo"
      >
        <span className="font-extrabold tracking-tight text-white lowercase">glo</span>
      </div>
    );
  }

  return (
    <div
      className={`${dim} rounded-xl bg-[#006B3F] flex items-center justify-center shrink-0 shadow-xs`}
      aria-label="9mobile"
    >
      <span className="font-extrabold tracking-tight text-[#A3E635]">9mob</span>
    </div>
  );
};

export const CableLogo: React.FC<{ provider: CableProviderId; size?: 'sm' | 'md' }> = ({
  provider,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'w-9 h-9 text-[10px]' : 'w-11 h-11 text-xs';
  if (provider === CableProviderId.DSTV) {
    return (
      <div className={`${dim} rounded-xl bg-[#0B2D6B] text-white font-extrabold flex items-center justify-center shrink-0`}>
        DStv
      </div>
    );
  }
  if (provider === CableProviderId.GOTV) {
    return (
      <div className={`${dim} rounded-xl bg-[#0F766E] text-white font-extrabold flex items-center justify-center shrink-0`}>
        GOtv
      </div>
    );
  }
  return (
    <div className={`${dim} rounded-xl bg-[#EA580C] text-white font-extrabold flex items-center justify-center shrink-0`}>
      Star
    </div>
  );
};

export const ServiceAvatar: React.FC<{
  service: ServiceType;
  network?: NetworkId;
}> = ({ service, network }) => {
  if (network) {
    return <NetworkLogo network={network} size="md" />;
  }

  const base = 'w-10 h-10 rounded-xl flex items-center justify-center shrink-0';
  switch (service) {
    case ServiceType.AIRTIME:
      return (
        <div className={`${base} bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400`}>
          <Smartphone className="w-5 h-5" />
        </div>
      );
    case ServiceType.DATA:
      return (
        <div className={`${base} bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400`}>
          <Wifi className="w-5 h-5" />
        </div>
      );
    case ServiceType.CABLE:
      return (
        <div className={`${base} bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400`}>
          <Tv className="w-5 h-5" />
        </div>
      );
    case ServiceType.ELECTRICITY:
      return (
        <div className={`${base} bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400`}>
          <Zap className="w-5 h-5" />
        </div>
      );
    case ServiceType.BETTING:
      return (
        <div className={`${base} bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400`}>
          <Trophy className="w-5 h-5" />
        </div>
      );
    case ServiceType.EDUCATION:
      return (
        <div className={`${base} bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400`}>
          <GraduationCap className="w-5 h-5" />
        </div>
      );
    case ServiceType.WALLET_FUND:
      return (
        <div className={`${base} bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400`}>
          <Wallet className="w-5 h-5" />
        </div>
      );
  }
};
