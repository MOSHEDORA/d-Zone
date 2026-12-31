import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  HeartHandshake,
  HeartPulse,
  LayoutGrid,
  Lock,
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
import { LockedChainOverlay } from './ComingSoonModal';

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
  dotColor: string;
  activeText: string;
  barColor: string;
  gradientFrom: string;
  gradientTo: string;
  softBg: string;
  softBorder: string;
  bubbleColor: string;
  activeShadow: string;
}[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    shortLabel: 'Shop',
    icon: LayoutGrid,
    dotColor: '#A6153A',
    activeText: '#FFFFFF',
    barColor: '#A6153A',
    gradientFrom: '#A6153A',
    gradientTo: '#620F15',
    softBg: '#FBEAD9',
    softBorder: '#DFB892',
    bubbleColor: 'rgba(166, 21, 58, 0.22)',
    activeShadow: '0 8px 20px -8px rgba(166, 21, 58, 0.55)',
  },
  {
    id: 'groceries',
    label: 'Groceries & Kirana',
    shortLabel: 'Kirana',
    icon: ShoppingBasket,
    dotColor: '#047857',
    activeText: '#FFFFFF',
    barColor: '#047857',
    gradientFrom: '#047857',
    gradientTo: '#065F46',
    softBg: '#EBF7F1',
    softBorder: '#9AD4BA',
    bubbleColor: 'rgba(4, 120, 87, 0.2)',
    activeShadow: '0 8px 20px -8px rgba(4, 120, 87, 0.5)',
  },
  {
    id: 'pharmacy',
    label: 'Health & Pharmacy',
    shortLabel: 'Pharmacy',
    icon: HeartPulse,
    dotColor: '#9E1B32',
    activeText: '#FFFFFF',
    barColor: '#9E1B32',
    gradientFrom: '#B81D4E',
    gradientTo: '#620F15',
    softBg: '#FCE8EE',
    softBorder: '#E5B2C1',
    bubbleColor: 'rgba(184, 29, 78, 0.2)',
    activeShadow: '0 8px 20px -8px rgba(158, 27, 50, 0.52)',
  },
  {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    icon: UtensilsCrossed,
    dotColor: '#C2410C',
    activeText: '#FFFFFF',
    barColor: '#C2410C',
    gradientFrom: '#C2410C',
    gradientTo: '#8A2C0A',
    softBg: '#FDEEE2',
    softBorder: '#E8BC96',
    bubbleColor: 'rgba(194, 65, 12, 0.2)',
    activeShadow: '0 8px 20px -8px rgba(194, 65, 12, 0.5)',
  },
];

function BubbleOrbs({ color }: { color: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="nav-bubble-orb nav-bubble-orb-1"
        style={{ backgroundColor: color }}
      />
      <span
        aria-hidden="true"
        className="nav-bubble-orb nav-bubble-orb-2"
        style={{ backgroundColor: color }}
      />
      <span
        aria-hidden="true"
        className="nav-bubble-orb nav-bubble-orb-3"
        style={{ backgroundColor: color }}
      />
    </>
  );
}

function DZoneMonogram({ accent = '#A6153A' }: { accent?: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="3" y="3" width="18" height="18" transform="rotate(45 12 12)" stroke="#C08964" strokeWidth="1.6" />
      <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" stroke="#271215" strokeWidth="1" />
      <rect x="8.5" y="8.5" width="7" height="7" transform="rotate(45 12 12)" fill={accent} />
    </svg>
  );
}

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

  const activeAccent = isClassifiedsHome
    ? '#0F766E'
    : isVolunteerHome
      ? '#A6153A'
      : isServicesHome
        ? '#1D4ED8'
        : storefrontSection === 'groceries'
          ? '#047857'
          : storefrontSection === 'food'
            ? '#C2410C'
            : '#A6153A';

  const activeHeaderLabel = isClassifiedsHome
    ? 'ReUse Exchange'
    : isVolunteerHome
      ? 'Care Hub'
      : isServicesHome
        ? 'Services'
        : isShopView || activeView === 'orders'
          ? storefrontSection === 'groceries'
            ? 'Kirana'
            : storefrontSection === 'pharmacy'
              ? 'Pharmacy'
              : storefrontSection === 'food'
                ? 'Dining'
                : 'Marketplace'
          : ROLE_LABELS[userRole];

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#FCF3E8]/94 backdrop-blur-xl border-b border-[#E4C5A3] shadow-[0_6px_24px_-16px_rgba(98,15,21,0.22)] safe-top safe-x">
        <div className="max-w-[1440px] mx-auto h-14 sm:h-[68px] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Minimalist Masthead Mark + Menu Drawer Trigger */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0">
            {showSidebarToggle && !choosingRole && (
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label="Toggle left navigation menu"
                aria-expanded={sidebarOpen}
                title="Open navigation menu"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-[#DFB892] bg-[#FFF8F1] text-[#271215] hover:border-[#A6153A] hover:bg-white active:scale-95 transition-all inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onGoHome}
              title="Go to D-Zone Home"
              className="flex items-center gap-2.5 text-left group min-w-0 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <DZoneMonogram accent={activeAccent} />
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-editorial text-xl sm:text-2xl tracking-[0.06em] font-semibold text-[#271215] group-hover:text-[#A6153A] transition-colors whitespace-nowrap leading-none">
                  D-Zone
                </span>
                {!choosingRole && (
                  <>
                    <span className="hidden 2xl:inline h-3.5 w-px bg-[#DFB892]" aria-hidden="true" />
                    <span className="hidden 2xl:inline font-mono text-[10px] uppercase tracking-[0.16em] text-[#6E5552] truncate">
                      {activeHeaderLabel}
                    </span>
                  </>
                )}
              </div>
            </button>
          </div>

          {/* Center: Highlighted Curved-Edge Rectangle Headings with Bubble Animations (Desktop >= 1024px) */}
          {!choosingRole && (
            <nav
              aria-label="Storefront worlds"
              className="hidden lg:flex flex-1 items-center justify-start xl:justify-center min-w-0 max-w-full overflow-x-auto no-scrollbar gap-1 xl:gap-1.5 2xl:gap-2 px-1 xl:px-2 py-2"
            >
              {STOREFRONT_SECTION_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = isShopView && storefrontSection === tab.id;
                const featureKey = tab.id === 'groceries' ? 'kirana' : tab.id;
                const isSoon = featureStatusMap?.[featureKey] === 'COMING_SOON';
                if (featureStatusMap?.[featureKey] === 'HIDDEN') return null;
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onSelectStorefrontSection(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`nav-bubble-pill relative overflow-hidden h-9 px-2 xl:px-2.5 2xl:px-3.5 inline-flex items-center gap-1 xl:gap-1.5 text-[11.5px] xl:text-[12px] 2xl:text-[13px] tracking-[0.01em] whitespace-nowrap shrink-0 cursor-pointer border ${isSoon ? 'border-dashed' : ''}`}
                    style={{
                      background: isActive
                        ? `linear-gradient(135deg, ${tab.gradientFrom} 0%, ${tab.gradientTo} 100%)`
                        : isSoon
                          ? 'linear-gradient(135deg, #FFF7E6 0%, #FDF2E4 100%)'
                          : tab.softBg,
                      borderColor: isSoon ? '#D97706' : isActive ? '#DFB892' : tab.softBorder,
                      color: isActive ? tab.activeText : isSoon ? '#78350F' : '#271215',
                      fontWeight: isActive ? 700 : 600,
                      boxShadow: isActive
                        ? `${tab.activeShadow}, inset 0 1px 0 rgba(255,255,255,0.38)`
                        : isSoon
                          ? 'inset 0 1px 0 rgba(255,255,255,0.85), 0 0 0 1px rgba(245,158,11,0.2)'
                          : 'inset 0 1px 0 rgba(255,255,255,0.85), 0 3px 10px -6px rgba(98,15,21,0.22)',
                    }}
                  >
                    <BubbleOrbs
                      color={isActive ? 'rgba(252, 231, 202, 0.34)' : tab.bubbleColor}
                    />
                    {isSoon && (
                      <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
                    )}
                    <Icon
                      className="relative z-10 w-3.5 h-3.5 shrink-0"
                      style={{ color: isActive ? '#FCE7CA' : isSoon ? '#B45309' : tab.dotColor }}
                    />
                    <span className="relative z-10 hidden 2xl:inline">{tab.label}</span>
                    <span className="relative z-10 2xl:hidden">{tab.shortLabel}</span>
                    {isSoon && (
                      <span
                        className="relative z-10 inline-flex items-center gap-0.5 text-[8.5px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB] shadow-xs"
                      >
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                        Soon
                      </span>
                    )}
                  </motion.button>
                );
              })}

              {featureStatusMap?.home_services !== 'HIDDEN' && (() => {
                const servicesSoon = featureStatusMap?.home_services === 'COMING_SOON';
                return (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onSelectServices}
                  aria-current={isServicesHome ? 'page' : undefined}
                  className={`nav-bubble-pill relative overflow-hidden h-9 px-2 xl:px-2.5 2xl:px-3.5 inline-flex items-center gap-1 xl:gap-1.5 text-[11.5px] xl:text-[12px] 2xl:text-[13px] tracking-[0.01em] whitespace-nowrap shrink-0 cursor-pointer border ${servicesSoon ? 'border-dashed' : ''}`}
                  style={{
                    background: isServicesHome
                      ? 'linear-gradient(135deg, #1D4ED8 0%, #1E3A8A 100%)'
                      : servicesSoon
                        ? 'linear-gradient(135deg, #FFF7E6 0%, #EEF4FF 100%)'
                        : '#EEF4FF',
                    borderColor: servicesSoon ? '#D97706' : isServicesHome ? '#DFB892' : '#BDD3FA',
                    color: isServicesHome ? '#FFFFFF' : servicesSoon ? '#78350F' : '#1E3A8A',
                    fontWeight: isServicesHome ? 700 : 600,
                    boxShadow: isServicesHome
                      ? '0 8px 20px -8px rgba(29,78,216,0.5), inset 0 1px 0 rgba(255,255,255,0.38)'
                      : servicesSoon
                        ? 'inset 0 1px 0 rgba(255,255,255,0.85), 0 0 0 1px rgba(245,158,11,0.2)'
                        : 'inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <BubbleOrbs
                    color={isServicesHome ? 'rgba(252,231,202,0.3)' : 'rgba(29,78,216,0.16)'}
                  />
                  {servicesSoon && (
                    <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
                  )}
                  <Wrench
                    className="relative z-10 w-3.5 h-3.5 shrink-0"
                    style={{ color: isServicesHome ? '#FCE7CA' : servicesSoon ? '#B45309' : '#1D4ED8' }}
                  />
                  <span className="relative z-10">Services</span>
                  {servicesSoon && (
                    <span
                      className="relative z-10 inline-flex items-center gap-0.5 text-[8.5px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB] shadow-xs"
                    >
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      Soon
                    </span>
                  )}
                </motion.button>
                );
              })()}

              <span className="w-px h-5 bg-[#DFB892] mx-0.5 shrink-0" aria-hidden="true" />

              {featureStatusMap?.reuse !== 'HIDDEN' && (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onSelectClassifieds}
                  aria-current={isClassifiedsHome ? 'page' : undefined}
                  className="nav-bubble-pill h-9 px-2 xl:px-2.5 2xl:px-3 inline-flex items-center gap-1 xl:gap-1.5 text-[11.5px] xl:text-[12px] 2xl:text-[13px] whitespace-nowrap shrink-0 cursor-pointer border"
                  style={{
                    background: isClassifiedsHome
                      ? 'linear-gradient(135deg, #0F766E 0%, #115E59 100%)'
                      : '#EBF7F5',
                    borderColor: isClassifiedsHome ? '#DFB892' : '#A6D9D2',
                    color: isClassifiedsHome ? '#FFFFFF' : '#0F766E',
                    fontWeight: isClassifiedsHome ? 700 : 600,
                  }}
                >
                  <BubbleOrbs
                    color={isClassifiedsHome ? 'rgba(252,231,202,0.3)' : 'rgba(15,118,110,0.16)'}
                  />
                  <Tag className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">ReUse</span>
                  {classifiedsUnreadCount > 0 && (
                    <span className="relative z-10 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F766E] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                      {classifiedsUnreadCount}
                    </span>
                  )}
                </motion.button>
              )}

              {featureStatusMap?.volunteer !== 'HIDDEN' && (() => {
                const careSoon = featureStatusMap?.volunteer === 'COMING_SOON';
                return (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onSelectVolunteer}
                  aria-current={isVolunteerHome ? 'page' : undefined}
                  className={`nav-bubble-pill relative overflow-hidden h-9 px-2 xl:px-2.5 2xl:px-3 inline-flex items-center gap-1 xl:gap-1.5 text-[11.5px] xl:text-[12px] 2xl:text-[13px] whitespace-nowrap shrink-0 cursor-pointer border ${careSoon ? 'border-dashed' : ''}`}
                  style={{
                    background: isVolunteerHome
                      ? 'linear-gradient(135deg, #A6153A 0%, #620F15 100%)'
                      : careSoon
                        ? 'linear-gradient(135deg, #FFF7E6 0%, #FCE8EE 100%)'
                        : '#FCE8EE',
                    borderColor: careSoon ? '#D97706' : isVolunteerHome ? '#DFB892' : '#E5B2C1',
                    color: isVolunteerHome ? '#FFFFFF' : careSoon ? '#78350F' : '#A6153A',
                    fontWeight: isVolunteerHome ? 700 : 600,
                  }}
                >
                  <BubbleOrbs
                    color={isVolunteerHome ? 'rgba(252,231,202,0.3)' : 'rgba(166,21,58,0.18)'}
                  />
                  {careSoon && (
                    <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
                  )}
                  <HeartHandshake className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">Care</span>
                  {careSoon ? (
                    <span className="relative z-10 inline-flex items-center gap-0.5 text-[8.5px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB]">
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      Soon
                    </span>
                  ) : volunteerUnreadCount > 0 && (
                    <span className="relative z-10 min-w-[16px] h-[16px] px-1 rounded-full bg-[#A6153A] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                      {volunteerUnreadCount}
                    </span>
                  )}
                </motion.button>
                );
              })()}
            </nav>
          )}

          {/* Right: Crisp Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!choosingRole && (
              <button
                type="button"
                onClick={onOpenRolePicker}
                className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl border border-[#DFB892] bg-[#FFF8F1] text-xs font-semibold text-[#271215] hover:border-[#A6153A] hover:bg-white active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#A6153A]" />
                <span className="hidden sm:inline">Roles</span>
              </button>
            )}

            {!choosingRole && userRole === 'buyer' && !isClassifiedsHome && !isVolunteerHome && (
              <button
                type="button"
                onClick={onOpenBag}
                aria-label="Shopping Bag"
                className="relative h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl border border-[#DFB892] bg-white text-xs font-semibold text-[#271215] hover:border-[#A6153A] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#620F15]" />
                <span className="hidden sm:inline">Bag</span>
                {bagCount > 0 && (
                  <span
                    className="min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-mono font-bold inline-flex items-center justify-center tabular-nums"
                    style={{ backgroundColor: activeAccent }}
                  >
                    {bagCount}
                  </span>
                )}
              </button>
            )}

            {!isSignedIn && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="gloss-btn h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-gradient-to-r from-[#A6153A] to-[#620F15] border border-[#DFB892]/70 text-[#FCF3E8] text-xs font-semibold hover:brightness-110 active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_6px_16px_-8px_rgba(98,15,21,0.55)]"
              >
                <LogIn className="w-3.5 h-3.5 text-[#FCE7CA]" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
        <GlossyScrollSheen />
      </header>

      {/* Mobile & Tablet Highlighted Curved-Edge Rectangle Rail with Bubble Animations (< 1024px) */}
      {!choosingRole && (
        <div className="lg:hidden bg-[#FCF3E8] border-b border-[#E4C5A3] px-3 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x safe-x">
          {STOREFRONT_SECTION_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = isShopView && storefrontSection === tab.id;
            const featureKey = tab.id === 'groceries' ? 'kirana' : tab.id;
            const isSoon = featureStatusMap?.[featureKey] === 'COMING_SOON';
            if (featureStatusMap?.[featureKey] === 'HIDDEN') return null;
            return (
              <motion.button
                key={`mob-${tab.id}`}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onSelectStorefrontSection(tab.id)}
                className={`nav-bubble-pill relative overflow-hidden px-3 py-1.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs border cursor-pointer ${isSoon ? 'border-dashed' : ''}`}
                style={{
                  background: isActive
                    ? `linear-gradient(135deg, ${tab.gradientFrom} 0%, ${tab.gradientTo} 100%)`
                    : isSoon
                      ? 'linear-gradient(135deg, #FFF7E6 0%, #FDF2E4 100%)'
                      : tab.softBg,
                  borderColor: isSoon ? '#D97706' : isActive ? '#DFB892' : tab.softBorder,
                  color: isActive ? '#FFFFFF' : isSoon ? '#78350F' : '#271215',
                  fontWeight: isActive ? 700 : 600,
                  boxShadow: isActive ? tab.activeShadow : 'inset 0 1px 0 rgba(255,255,255,0.85)',
                }}
              >
                <BubbleOrbs
                  color={isActive ? 'rgba(252,231,202,0.34)' : tab.bubbleColor}
                />
                {isSoon && (
                  <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
                )}
                <Icon
                  className="relative z-10 w-3.5 h-3.5 shrink-0"
                  style={{ color: isActive ? '#FCE7CA' : isSoon ? '#B45309' : tab.dotColor }}
                />
                <span className="relative z-10">{tab.shortLabel}</span>
                {isSoon && (
                  <span className="relative z-10 inline-flex items-center gap-0.5 text-[8px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB]">
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                    Soon
                  </span>
                )}
              </motion.button>
            );
          })}
          {featureStatusMap?.home_services !== 'HIDDEN' && (() => {
            const servicesSoon = featureStatusMap?.home_services === 'COMING_SOON';
            return (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onSelectServices}
            aria-current={isServicesHome ? 'page' : undefined}
            className={`nav-bubble-pill relative overflow-hidden px-3 py-1.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs border cursor-pointer ${servicesSoon ? 'border-dashed' : ''}`}
            style={{
              background: isServicesHome
                ? 'linear-gradient(135deg, #1D4ED8 0%, #1E3A8A 100%)'
                : servicesSoon
                  ? 'linear-gradient(135deg, #FFF7E6 0%, #EEF4FF 100%)'
                  : '#EEF4FF',
              borderColor: servicesSoon ? '#D97706' : isServicesHome ? '#DFB892' : '#BDD3FA',
              color: isServicesHome ? '#FFFFFF' : servicesSoon ? '#78350F' : '#1E3A8A',
              fontWeight: isServicesHome ? 700 : 600,
            }}
          >
            <BubbleOrbs
              color={isServicesHome ? 'rgba(252,231,202,0.3)' : 'rgba(29,78,216,0.16)'}
            />
            {servicesSoon && (
              <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
            )}
            <Wrench className="relative z-10 w-3.5 h-3.5 shrink-0" style={{ color: isServicesHome ? '#FCE7CA' : servicesSoon ? '#B45309' : '#1D4ED8' }} />
            <span className="relative z-10">Services</span>
            {servicesSoon && (
              <span className="relative z-10 inline-flex items-center gap-0.5 text-[8px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB]">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                Soon
              </span>
            )}
          </motion.button>
            );
          })()}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onSelectClassifieds}
            aria-current={isClassifiedsHome ? 'page' : undefined}
            className="nav-bubble-pill px-3 py-1.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs border cursor-pointer"
            style={{
              background: isClassifiedsHome
                ? 'linear-gradient(135deg, #0F766E 0%, #115E59 100%)'
                : '#EBF7F5',
              borderColor: isClassifiedsHome ? '#DFB892' : '#A6D9D2',
              color: isClassifiedsHome ? '#FFFFFF' : '#0F766E',
              fontWeight: isClassifiedsHome ? 700 : 600,
            }}
          >
            <BubbleOrbs
              color={isClassifiedsHome ? 'rgba(252,231,202,0.3)' : 'rgba(15,118,110,0.16)'}
            />
            <Tag className="relative z-10 w-3.5 h-3.5 shrink-0" />
            <span className="relative z-10">ReUse</span>
            {classifiedsUnreadCount > 0 && (
              <span className="relative z-10 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0F766E] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                {classifiedsUnreadCount}
              </span>
            )}
          </motion.button>
          {featureStatusMap?.volunteer !== 'HIDDEN' && (() => {
            const careSoon = featureStatusMap?.volunteer === 'COMING_SOON';
            return (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onSelectVolunteer}
            aria-current={isVolunteerHome ? 'page' : undefined}
            className={`nav-bubble-pill relative overflow-hidden px-3 py-1.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs border cursor-pointer ${careSoon ? 'border-dashed' : ''}`}
            style={{
              background: isVolunteerHome
                ? 'linear-gradient(135deg, #A6153A 0%, #620F15 100%)'
                : careSoon
                  ? 'linear-gradient(135deg, #FFF7E6 0%, #FCE8EE 100%)'
                  : '#FCE8EE',
              borderColor: careSoon ? '#D97706' : isVolunteerHome ? '#DFB892' : '#E5B2C1',
              color: isVolunteerHome ? '#FFFFFF' : careSoon ? '#78350F' : '#A6153A',
              fontWeight: isVolunteerHome ? 700 : 600,
            }}
          >
            <BubbleOrbs
              color={isVolunteerHome ? 'rgba(252,231,202,0.3)' : 'rgba(166,21,58,0.18)'}
            />
            {careSoon && (
              <LockedChainOverlay className="absolute inset-0 w-full h-full opacity-55" />
            )}
            <HeartHandshake className="relative z-10 w-3.5 h-3.5 shrink-0" />
            <span className="relative z-10">Care</span>
            {careSoon ? (
              <span className="relative z-10 inline-flex items-center gap-0.5 text-[8px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full font-extrabold border border-[#FCD34D] bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB]">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                Soon
              </span>
            ) : volunteerUnreadCount > 0 && (
              <span className="relative z-10 min-w-[15px] h-[15px] px-1 rounded-full bg-[#A6153A] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                {volunteerUnreadCount}
              </span>
            )}
          </motion.button>
            );
          })()}
        </div>
      )}
    </>
  );
};
