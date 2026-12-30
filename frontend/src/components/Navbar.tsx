import React from 'react';
import {
  ArrowLeftRight,
  HeartHandshake,
  HeartPulse,
  LayoutGrid,
  LogIn,
  Menu,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type { AppView, StorefrontSection, UserRole } from '../types';
import { GlossyScrollSheen } from './GlossySurface';

interface NavbarProps {
  userRole: UserRole;
  activeView: AppView;
  storefrontSection: StorefrontSection;
  bagCount: number;
  classifiedsUnreadCount?: number;
  volunteerUnreadCount?: number;
  featureStatusMap?: Record<string, 'ACTIVE' | 'COMING_SOON' | 'HIDDEN'>;
  isSignedIn: boolean;
  choosingRole: boolean;
  showSidebarToggle: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar: () => void;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onSelectServices: () => void;
  onSelectClassifieds: () => void;
  onSelectVolunteer: () => void;
  onOpenBag: () => void;
  onOpenAuth: () => void;
  onGoHome: () => void;
  onOpenRolePicker: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  buyer: 'Buy Products',
  service_buyer: 'Services',
  seller: 'Sale Products',
  service_supplier: 'Sale Services',
  employee: 'Employee Portal',
  admin: 'Admin Console',
};

const STOREFRONT_SECTION_TABS: readonly {
  id: StorefrontSection;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
  activeClass: string;
}[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    shortLabel: 'Marketplace',
    icon: LayoutGrid,
    activeClass: 'bg-[#171514] text-white border-[#171514] shadow-xs',
  },
  {
    id: 'groceries',
    label: 'Groceries & Kirana',
    shortLabel: 'Kirana',
    icon: ShoppingBasket,
    activeClass: 'bg-[#047857] text-white border-[#047857] shadow-xs',
  },
  {
    id: 'pharmacy',
    label: 'Health & Pharmacy',
    shortLabel: 'Pharmacy',
    icon: HeartPulse,
    activeClass: 'bg-[#9E1B32] text-white border-[#9E1B32] shadow-xs',
  },
  {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    icon: UtensilsCrossed,
    activeClass: 'bg-[#EA580C] text-white border-[#EA580C] shadow-xs',
  },
];

export const Navbar: React.FC<NavbarProps> = ({
  userRole,
  activeView,
  storefrontSection,
  bagCount,
  classifiedsUnreadCount = 0,
  volunteerUnreadCount = 0,
  featureStatusMap,
  isSignedIn,
  choosingRole,
  showSidebarToggle,
  sidebarOpen = false,
  onToggleSidebar,
  onSelectStorefrontSection,
  onSelectServices,
  onSelectClassifieds,
  onSelectVolunteer,
  onOpenBag,
  onOpenAuth,
  onGoHome,
  onOpenRolePicker,
}) => {
  const isServicesHome =
    !choosingRole && (userRole === 'service_buyer' || activeView === 'services');
  const isClassifiedsHome = !choosingRole && activeView === 'classifieds';
  const isVolunteerHome = !choosingRole && activeView === 'volunteer';
  const isShopView =
    !choosingRole && userRole === 'buyer' && activeView === 'shop';
  const activeHeaderLabel = isClassifiedsHome
    ? 'D-Zone ReUse'
    : isVolunteerHome
      ? 'Volunteer & Care'
      : isServicesHome
        ? 'Services'
        : isShopView || activeView === 'orders'
          ? storefrontSection === 'groceries'
            ? 'Groceries & Kirana'
            : storefrontSection === 'pharmacy'
              ? 'Health & Pharmacy'
              : storefrontSection === 'food'
                ? 'Food & Dining'
                : 'Marketplace'
          : ROLE_LABELS[userRole];

  return (
    <>
    <header className="sticky top-0 z-40 bg-white/96 backdrop-blur-md border-b border-[#E8E3DA] safe-top safe-x">
      <div className="h-14 sm:h-16 px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Three-Lines Left Navigation Pane Toggle + Clean Brand Mark */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          {showSidebarToggle && !choosingRole && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Toggle left navigation menu"
              aria-expanded={sidebarOpen}
              title="Open navigation menu (Buy Products, Services, Buy & Sell, Volunteer)"
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg border border-[#E5E0D8] bg-[#FAF9F7] text-[#171514] hover:border-[#171514] hover:bg-white active:scale-95 transition-all inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={onGoHome}
            title="Go to Marketplace Home"
            className="flex items-center gap-2 text-left group min-w-0 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <span className="font-serif text-base sm:text-xl lg:text-2xl tracking-[0.08em] sm:tracking-[0.14em] font-semibold text-[#171514] group-hover:text-[#9E1B32] transition-colors whitespace-nowrap">
              D-ZONE
            </span>
            {!choosingRole && (
              <>
                <span className="text-[#D4CCC0] hidden 2xl:inline">/</span>
                <span className="text-xs sm:text-sm font-medium text-[#5C564E] truncate hidden 2xl:inline">
                  {activeHeaderLabel}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Center Top Bar Screen Switcher (Desktop >=1024px) */}
        {!choosingRole && (
          <nav
            aria-label="Storefront screens"
            className="hidden lg:flex flex-1 justify-center min-w-0 mx-1.5"
          >
            <div className="flex items-center gap-0.5 xl:gap-1 p-1 rounded-xl bg-[#F5F2EC] border border-[#E6E0D6] max-w-full overflow-x-auto no-scrollbar">
              {STOREFRONT_SECTION_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = isShopView && storefrontSection === tab.id;
                const featureKey = tab.id === 'groceries' ? 'kirana' : tab.id;
                const isSoon = featureStatusMap?.[featureKey] === 'COMING_SOON';
                if (featureStatusMap?.[featureKey] === 'HIDDEN') return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectStorefrontSection(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-8 px-2 xl:px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? tab.activeClass
                        : 'border-transparent text-[#4A453F] hover:text-[#171514] hover:bg-white/75'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden 2xl:inline">{tab.label}</span>
                    <span className="2xl:hidden">{tab.shortLabel}</span>
                    {isSoon && (
                      <span className="text-[8px] font-bold uppercase tracking-wide px-1 py-px rounded bg-amber-100 text-amber-800 border border-amber-200">
                        Soon
                      </span>
                    )}
                  </button>
                );
              })}
              {featureStatusMap?.home_services !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectServices}
                  aria-current={isServicesHome ? 'page' : undefined}
                  className={`h-8 px-2 xl:px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                    isServicesHome
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-xs'
                      : 'border-transparent text-[#4A453F] hover:text-[#171514] hover:bg-white/75'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Services</span>
                  {featureStatusMap?.home_services === 'COMING_SOON' && (
                    <span className="text-[8px] font-bold uppercase tracking-wide px-1 py-px rounded bg-amber-100 text-amber-800 border border-amber-200">
                      Soon
                    </span>
                  )}
                </button>
              )}
              <span className="w-px h-5 bg-[#DDD6CB] mx-0.5 shrink-0" aria-hidden="true" />
              {featureStatusMap?.reuse !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectClassifieds}
                  aria-current={isClassifiedsHome ? 'page' : undefined}
                  className={`h-8 px-2 xl:px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                    isClassifiedsHome
                      ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                      : 'border-transparent text-[#0F766E] hover:bg-teal-50'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>ReUse</span>
                  {classifiedsUnreadCount > 0 && (
                    <span className={`min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold inline-flex items-center justify-center ${
                      isClassifiedsHome ? 'bg-white text-[#0F766E]' : 'bg-[#0F766E] text-white'
                    }`}>
                      {classifiedsUnreadCount}
                    </span>
                  )}
                </button>
              )}
              {featureStatusMap?.volunteer !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectVolunteer}
                  aria-current={isVolunteerHome ? 'page' : undefined}
                  className={`h-8 px-2 xl:px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                    isVolunteerHome
                      ? 'bg-[#9F1239] text-white border-[#9F1239] shadow-xs'
                      : 'border-transparent text-[#9F1239] hover:bg-rose-50'
                  }`}
                >
                  <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                  <span>Volunteer</span>
                  {featureStatusMap?.volunteer === 'COMING_SOON' && (
                    <span className="text-[8px] font-bold uppercase tracking-wide px-1 py-px rounded bg-amber-100 text-amber-800 border border-amber-200">
                      Soon
                    </span>
                  )}
                  {volunteerUnreadCount > 0 && (
                    <span className={`min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold inline-flex items-center justify-center ${
                      isVolunteerHome ? 'bg-white text-[#9F1239]' : 'bg-[#BE123C] text-white'
                    }`}>
                      {volunteerUnreadCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </nav>
        )}

        {/* Right: Focused Contextual Controls Only */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {!choosingRole && (
            <button
              type="button"
              onClick={onOpenRolePicker}
              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg border border-[#E5E0D8] bg-[#FAF9F7] text-xs font-medium text-[#171514] hover:border-[#171514] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#9E1B32]" />
              <span className="hidden sm:inline">Roles</span>
            </button>
          )}

          {!choosingRole && userRole === 'buyer' && !isClassifiedsHome && !isVolunteerHome && (
            <button
              type="button"
              onClick={onOpenBag}
              aria-label="Shopping Bag"
              className="relative h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg border border-[#E5E0D8] bg-white text-xs font-medium text-[#171514] hover:border-[#171514] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Bag</span>
              {bagCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#9E1B32] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {bagCount}
                </span>
              )}
            </button>
          )}

          {!isSignedIn && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-lg bg-[#171514] text-white text-xs font-medium hover:bg-[#9E1B32] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
      <GlossyScrollSheen />
    </header>

    {/* Scroll-away Mobile & Tablet Screen Switcher (<1024px) so vertical space stays open while scrolling */}
    {!choosingRole && (
      <div className="lg:hidden bg-white border-b border-[#EFEAE1] px-2.5 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x safe-x">
        {STOREFRONT_SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = isShopView && storefrontSection === tab.id;
          return (
            <button
              key={`mob-${tab.id}`}
              type="button"
              onClick={() => onSelectStorefrontSection(tab.id)}
              className={`min-h-[34px] px-3 rounded-full border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                isActive
                  ? tab.activeClass
                  : 'bg-[#FAF9F7] border-[#E6E0D6] text-[#4A453F]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onSelectServices}
          aria-current={isServicesHome ? 'page' : undefined}
          className={`min-h-[34px] px-3 rounded-full border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
            isServicesHome
              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-xs'
              : 'bg-[#FAF9F7] border-[#E6E0D6] text-[#4A453F]'
          }`}
        >
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>Services</span>
        </button>
        <button
          type="button"
          onClick={onSelectClassifieds}
          aria-current={isClassifiedsHome ? 'page' : undefined}
          className={`min-h-[34px] px-3 rounded-full border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
            isClassifiedsHome
              ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
              : 'bg-teal-50/70 border-teal-200 text-[#0F766E]'
          }`}
        >
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span>Buy &amp; Sell</span>
          {classifiedsUnreadCount > 0 && (
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-[#171514] text-[9px] font-bold inline-flex items-center justify-center">
              {classifiedsUnreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onSelectVolunteer}
          aria-current={isVolunteerHome ? 'page' : undefined}
          className={`min-h-[34px] px-3 rounded-full border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
            isVolunteerHome
              ? 'bg-[#9F1239] text-white border-[#9F1239] shadow-xs'
              : 'bg-rose-50/70 border-rose-200 text-[#9F1239]'
          }`}
        >
          <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
          <span>Volunteer</span>
          {volunteerUnreadCount > 0 && (
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#BE123C] text-white text-[9px] font-bold inline-flex items-center justify-center">
              {volunteerUnreadCount}
            </span>
          )}
        </button>
      </div>
    )}
    </>
  );
};
