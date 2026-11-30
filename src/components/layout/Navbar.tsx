import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { changeLanguage } from '../../i18n/i18n';
import { FamilyProfile, UserAuth } from '../../types';
import {
  ShieldCheck,
  Activity,
  ScanLine,
  Pill,
  Users,
  Globe,
  Moon,
  Sun,
  ChevronDown,
  UserCheck,
  HeartPulse,
  LogOut,
  MessageSquare,
  Sparkles,
  FileText,
  Settings,
} from 'lucide-react';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  profiles: FamilyProfile[];
  activeProfile: FamilyProfile | null;
  onSelectProfile: (id: string) => void;
  userAuth: UserAuth | null;
  onLogout: () => void;
}

export function Navbar({
  currentTab,
  onTabChange,
  profiles,
  activeProfile,
  onSelectProfile,
  userAuth,
  onLogout,
}: NavbarProps) {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language === 'hi' ? 'hi' : 'en';
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('vedashield_theme') === 'dark';
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('vedashield_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('vedashield_theme', 'light');
    }
  }, [darkMode]);

  const toggleLanguage = () => {
    const next = currentLang === 'en' ? 'hi' : 'en';
    changeLanguage(next);
  };

  const primaryNav = [
    { id: 'anatomy', label: currentLang === 'hi' ? '3D एनाटॉमी' : '3D Atlas', icon: HeartPulse },
    { id: 'scanner', label: currentLang === 'hi' ? 'रिपोर्ट स्कैन' : 'Scan Report', icon: ScanLine },
    { id: 'dashboard', label: currentLang === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: Activity },
    {
      id: 'chat',
      label: currentLang === 'hi' ? 'लक्षण चर्चा' : 'Symptom AI',
      icon: MessageSquare,
      highlight: true,
    },
  ];
  const secondaryNav = [
    { id: 'wellness', label: t('nav.wellness'), icon: Sparkles },
    { id: 'medicines', label: t('nav.medicines'), icon: Pill },
    { id: 'records', label: t('nav.records'), icon: FileText },
    { id: 'family', label: t('nav.family'), icon: Users },
    { id: 'settings', label: t('nav.settings'), icon: Settings },
  ];
  const isSecondaryActive = secondaryNav.some((s) => s.id === currentTab);

  return (
    <>
    <header className="sticky top-0 z-40 w-full border-b border-emerald-100 bg-white/85 backdrop-blur-md dark:border-emerald-950 dark:bg-slate-900/85 transition-colors">
      <div className="max-w-7xl mx-auto px-1.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-12 sm:h-16 gap-1">
          {/* Logo and Brand */}
          <div
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-1.5 sm:gap-2 cursor-pointer group min-w-0 shrink-0"
          >
            <div className="relative flex items-center justify-center w-7 h-7 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-700 via-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <ShieldCheck className="w-4 h-4 sm:w-6 sm:h-6" />
              <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-[13px] sm:text-lg font-black tracking-tight bg-gradient-to-r from-emerald-800 to-teal-700 dark:from-emerald-400 dark:to-teal-300 bg-clip-text text-transparent">
                  VedaShield
                </span>
                <span className="text-[9px] sm:text-xs px-1 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  AI
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                {currentLang === 'hi' ? 'परिवार स्वास्थ्य व 3D एनाटॉमी' : 'Family Health & 3D Anatomy'}
              </p>
            </div>
          </div>

          {/* Desktop Nav Items (Clean 4 Primary + More Dropdown — Zero 1280px Overflow) */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700 relative">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    setMoreMenuOpen(false);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? item.highlight
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-white text-emerald-800 dark:bg-slate-900 dark:text-emerald-400 shadow-sm'
                      : item.highlight
                      ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-700/50'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => setMoreMenuOpen(!moreMenuOpen)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                isSecondaryActive || moreMenuOpen
                  ? 'bg-white text-emerald-800 dark:bg-slate-900 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{currentLang === 'hi' ? 'अन्य' : 'More'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {moreMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-50">
                {secondaryNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onTabChange(item.id);
                        setMoreMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:bg-emerald-50 dark:hover:bg-slate-800 ${
                        currentTab === item.id ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* Right Header Actions (Fits 360px cleanly) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Active Family Member Dropdown */}
            {activeProfile && (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-1 px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-all text-[11px] sm:text-xs"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activeProfile.avatarColor || '#059669' }}
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200 max-w-[50px] sm:max-w-[120px] truncate">
                    {activeProfile.name}
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    ({t(`family.relationships.${activeProfile.relationship}`)})
                  </span>
                  <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {t('family.switchMember')}
                    </div>
                    {profiles.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          onSelectProfile(p.id);
                          setProfileDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors ${
                          p.id === activeProfile.id
                            ? 'bg-emerald-50/70 dark:bg-slate-800/80 font-bold text-emerald-800 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: p.avatarColor || '#059669' }}
                          />
                          <span className="truncate">{p.name}</span>
                        </div>
                        {p.id === activeProfile.id && (
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        )}
                      </button>
                    ))}
                    <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                      <button
                        onClick={() => {
                          onTabChange('family');
                          setProfileDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
                      >
                        + {t('family.addMember')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Language Switcher */}
            <button
              onClick={toggleLanguage}
              title="Switch Language / भाषा बदलें"
              className="flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 transition-all"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">{currentLang === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            {/* Dark Mode Switcher */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle Light/Dark Theme"
              className="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>

            {/* Sign Out / Guest Indicator */}
            {userAuth && (
              <button
                onClick={onLogout}
                title={userAuth.isGuest ? 'Exit Guest Session' : 'Sign Out'}
                className="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-red-600 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>

      {/* Mobile Bottom Navigation Bar (5 Clean Thumb Targets — Zero 360px-430px Overflow) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 px-1 py-1">
        <div className="flex items-center justify-around">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onTabChange(item.id);
                  setMoreMenuOpen(false);
                }}
                className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <div className={`p-1 rounded-lg ${isActive ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300' : ''}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="truncate max-w-[68px]">{item.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMoreMenuOpen(!moreMenuOpen)}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl text-[10px] font-medium transition-colors ${
              isSecondaryActive || moreMenuOpen
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <div className={`p-1 rounded-lg ${isSecondaryActive ? 'bg-emerald-100 dark:bg-emerald-950/80' : ''}`}>
              <Settings className="w-4 h-4" />
            </div>
            <span>{currentLang === 'hi' ? 'अन्य' : 'More'}</span>
          </button>
        </div>
        {moreMenuOpen && (
          <div className="absolute bottom-full right-2 mb-2 w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl py-1 z-50">
            {secondaryNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    setMoreMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:bg-emerald-50 dark:hover:bg-slate-800 ${
                    currentTab === item.id ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
