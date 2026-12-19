import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Fingerprint,
  Gift,
  HelpCircle,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  Users,
  WifiOff,
} from 'lucide-react';
import { ActiveRoute, UserAccount } from '../../types/vtu';
import { FAQ_ITEMS } from '../../data/mockData';
import { createSalt, formatPhoneDisplay, hashPin, normalizeNigerianPhone, verifyPin } from '../../utils/format';

interface ProfileScreenProps {
  user: UserAccount;
  darkMode: boolean;
  simulateOffline: boolean;
  unreadNotifications: number;
  onToggleDarkMode: () => void;
  onToggleOfflineSimulation: () => void;
  onUpdateUser: (updated: UserAccount) => void;
  onNavigate: (route: ActiveRoute) => void;
  onLogout: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  darkMode,
  simulateOffline,
  unreadNotifications,
  onToggleDarkMode,
  onToggleOfflineSimulation,
  onUpdateUser,
  onNavigate,
  onLogout,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [email, setEmail] = useState(user.email);

  const [changingPin, setChangingPin] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSent, setSupportSent] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) return;
    onUpdateUser({
      ...user,
      fullName: fullName.trim(),
      phone: normalizeNigerianPhone(phone),
      email: email.trim(),
      virtualAccountName: `Babadata / ${fullName.trim()}`,
    });
    setEditingProfile(false);
  };

  const handleChangePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (!verifyPin(oldPin, user.pinSalt, user.pinHash)) {
      setPinMsg({ type: 'err', text: 'Current PIN is incorrect.' });
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinMsg({ type: 'err', text: 'New PIN must be exactly 4 digits.' });
      return;
    }
    const newSalt = createSalt();
    onUpdateUser({
      ...user,
      pinSalt: newSalt,
      pinHash: hashPin(newPin, newSalt),
    });
    setOldPin('');
    setNewPin('');
    setPinMsg({ type: 'ok', text: 'Transaction PIN updated securely.' });
    setTimeout(() => {
      setChangingPin(false);
      setPinMsg(null);
    }, 1200);
  };

  const handleSendSupport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportMessage.trim()) return;
    setSupportMessage('');
    setSupportSent(true);
    setTimeout(() => setSupportSent(false), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Profile &amp; Security
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Manage your account, transaction PIN, preferences, and support.
        </p>
      </div>

      {/* Account Header Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#0B1F4B] text-white font-extrabold text-lg flex items-center justify-center shrink-0">
              {user.fullName
                .split(' ')
                .slice(0, 2)
                .map((s) => s[0])
                .join('')
                .toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {user.fullName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {formatPhoneDisplay(user.phone)} · {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingProfile((v) => !v)}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
          >
            {editingProfile ? 'Cancel' : 'Edit'}
          </button>
        </div>

        {editingProfile && (
          <form onSubmit={handleSaveProfile} className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(normalizeNigerianPhone(e.target.value))}
                  placeholder="0803 123 4567"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-sm text-slate-500"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              Save Changes
            </button>
          </form>
        )}
      </section>

      {/* Shortcuts */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        <MenuRow
          icon={Users}
          title="Saved Beneficiaries"
          subtitle="Manage frequent phone numbers, smartcards & meters"
          onClick={() => onNavigate({ view: 'beneficiaries' })}
        />
        <MenuRow
          icon={Gift}
          title="Refer & Earn"
          subtitle={`Code: ${user.referralCode} · Bonus available`}
          onClick={() => onNavigate({ view: 'referral' })}
        />
        <MenuRow
          icon={Bell}
          title="Notifications"
          subtitle={
            unreadNotifications > 0
              ? `${unreadNotifications} unread alerts`
              : 'Transaction updates and promo alerts'
          }
          onClick={() => onNavigate({ view: 'notifications' })}
        />
        {user.isAdmin && (
          <MenuRow
            icon={SlidersHorizontal}
            title="Owner & Admin Dashboard"
            subtitle="Reseller margins, plan prices, revenue & failed txns"
            onClick={() => onNavigate({ view: 'admin' })}
          />
        )}
      </section>

      {/* Security & Preferences */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {/* Change PIN */}
        <div className="p-4">
          <button
            type="button"
            onClick={() => setChangingPin((v) => !v)}
            className="w-full flex items-center justify-between text-left min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Change 4-Digit PIN
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  PINs are hashed and never stored in plain text
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                changingPin ? 'rotate-180' : ''
              }`}
            />
          </button>

          {changingPin && (
            <form onSubmit={handleChangePin} className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={oldPin}
                  onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Current PIN"
                  className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="New 4-digit PIN"
                  className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular text-slate-900 dark:text-white"
                />
              </div>
              {pinMsg && (
                <p
                  className={`text-xs font-semibold ${
                    pinMsg.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {pinMsg.text}
                </p>
              )}
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                Update PIN
              </button>
            </form>
          )}
        </div>

        {/* Biometric Toggle */}
        <ToggleRow
          icon={Fingerprint}
          title="Fingerprint Login & Payment"
          subtitle="Authorize purchases quickly with device biometrics"
          checked={user.biometricEnabled}
          onChange={() =>
            onUpdateUser({ ...user, biometricEnabled: !user.biometricEnabled })
          }
        />

        {/* Notification toggles */}
        <ToggleRow
          icon={User}
          title="Transaction Push Alerts"
          subtitle="Instant receipts and auto-refund updates"
          checked={user.notifyTransactions}
          onChange={() =>
            onUpdateUser({ ...user, notifyTransactions: !user.notifyTransactions })
          }
        />

        {/* Dark mode toggle */}
        <ToggleRow
          icon={darkMode ? Sun : Moon}
          title={darkMode ? 'Dark Mode Enabled' : 'Light Mode Enabled'}
          subtitle="Switch app appearance for day or night"
          checked={darkMode}
          onChange={onToggleDarkMode}
        />

        {/* Offline state tester */}
        <ToggleRow
          icon={WifiOff}
          title="Simulate Offline Network"
          subtitle="Test Babadata offline error handling on slow connections"
          checked={simulateOffline}
          onChange={onToggleOfflineSimulation}
        />
      </section>

      {/* Support & FAQ */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Customer Support
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fast Nigerian support on WhatsApp or in-app
              </p>
            </div>
          </div>
          <a
            href={`https://wa.me/2348002223282?text=${encodeURIComponent(
              `Hello Babadata Support, my phone is ${user.phone}. I need help with:`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chat on WhatsApp</span>
          </a>
        </div>

        <form onSubmit={handleSendSupport} className="flex gap-2">
          <input
            type="text"
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder="Or send a quick message to support..."
            className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#0B1F4B] dark:bg-blue-600 text-white text-xs font-bold"
          >
            Send
          </button>
        </form>
        {supportSent && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Message sent. A support agent will reply shortly.
          </p>
        )}

        {/* FAQ Accordion */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Frequently Asked Questions</span>
          </div>
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs font-bold text-slate-800 dark:text-slate-200 min-h-[44px]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-4 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Security Notice & Logout */}
      <div className="space-y-3 pb-4">
        <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Babadata never asks for your PIN or password.</span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[48px] rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
};

const MenuRow: React.FC<{
  icon: React.FC<{ className?: string }>;
  title: string;
  subtitle: string;
  onClick: () => void;
}> = ({ icon: Icon, title, subtitle, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors min-h-[64px]"
  >
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
      </div>
    </div>
    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
  </button>
);

const ToggleRow: React.FC<{
  icon: React.FC<{ className?: string }>;
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: () => void;
}> = ({ icon: Icon, title, subtitle, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 p-4 min-h-[64px]">
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={onChange}
      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
        checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
