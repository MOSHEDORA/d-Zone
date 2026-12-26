import { motion } from 'motion/react';
import {
  BarChart3,
  BellRing,
  Briefcase,
  ClipboardList,
  Home,
  LayoutGrid,
  Menu,
  Package,
  ShoppingBag,
  Truck,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import type { AppView, UserRole } from '../types';

interface MobileBottomNavProps {
  userRole: UserRole;
  activeView: AppView;
  bagCount: number;
  ordersCount: number;
  newServiceAlertCount: number;
  isSignedIn: boolean;
  choosingRole: boolean;
  onSelectHome: () => void;
  onSelectServices: () => void;
  onOpenOrders: () => void;
  onOpenBag: () => void;
  onOpenAccountOrAuth: () => void;
  onOpenSellerTab?: (tab: 'overview' | 'orders' | 'catalog' | 'nearby') => void;
  onOpenSupplierTab?: (tab: 'alerts' | 'jobs' | 'menu' | 'profile') => void;
  onOpenMenu: () => void;
  activeSellerTab?: string;
  activeSupplierTab?: string;
}

function tapHaptic() {
  try {
    (window as unknown as { DZoneNative?: { vibrateTap?: () => void } }).DZoneNative?.vibrateTap?.();
  } catch {
    // Non-native browser environment
  }
}

interface NavItem {
  id: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

/**
 * Flipkart/Amazon-style thumb-zone bottom tab bar for mobile & native Android app (< 768px).
 */
export function MobileBottomNav({
  userRole,
  activeView,
  bagCount,
  ordersCount,
  newServiceAlertCount,
  isSignedIn,
  choosingRole,
  onSelectHome,
  onSelectServices,
  onOpenOrders,
  onOpenBag,
  onOpenAccountOrAuth,
  onOpenSellerTab,
  onOpenSupplierTab,
  onOpenMenu,
  activeSellerTab,
  activeSupplierTab,
}: MobileBottomNavProps) {
  if (
    choosingRole ||
    userRole === 'admin' ||
    userRole === 'employee' ||
    (userRole === 'seller' && !onOpenSellerTab)
  ) {
    return null;
  }

  let items: NavItem[];
  let accentColor = '#9E1B32';

  if (userRole === 'seller' && onOpenSellerTab) {
    accentColor = '#9E1B32';
    items = [
      {
        id: 'seller-overview',
        label: 'Sales',
        icon: BarChart3,
        active: activeView === 'seller' && activeSellerTab === 'overview',
        onClick: () => onOpenSellerTab('overview'),
      },
      {
        id: 'seller-orders',
        label: 'Orders',
        icon: Truck,
        active: activeView === 'seller' && activeSellerTab === 'orders',
        badge: ordersCount,
        onClick: () => onOpenSellerTab('orders'),
      },
      {
        id: 'seller-catalog',
        label: 'Catalog',
        icon: Package,
        active: activeView === 'seller' && activeSellerTab === 'catalog',
        onClick: () => onOpenSellerTab('catalog'),
      },
      {
        id: 'seller-alerts',
        label: 'Alerts',
        icon: BellRing,
        active: activeView === 'seller' && activeSellerTab === 'nearby',
        badge: newServiceAlertCount,
        onClick: () => onOpenSellerTab('nearby'),
      },
      {
        id: 'seller-menu',
        label: 'Menu',
        icon: Menu,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else if (userRole === 'service_supplier' && onOpenSupplierTab) {
    accentColor = '#1D4ED8';
    items = [
      {
        id: 'sup-alerts',
        label: 'Alerts',
        icon: BellRing,
        active: activeView === 'service_supplier' && activeSupplierTab === 'alerts',
        badge: newServiceAlertCount,
        onClick: () => onOpenSupplierTab('alerts'),
      },
      {
        id: 'sup-jobs',
        label: 'Jobs',
        icon: Briefcase,
        active: activeView === 'service_supplier' && activeSupplierTab === 'jobs',
        onClick: () => onOpenSupplierTab('jobs'),
      },
      {
        id: 'sup-menu',
        label: 'Services',
        icon: ClipboardList,
        active: activeView === 'service_supplier' && activeSupplierTab === 'menu',
        onClick: () => onOpenSupplierTab('menu'),
      },
      {
        id: 'sup-profile',
        label: 'Profile',
        icon: UserIcon,
        active: activeView === 'service_supplier' && activeSupplierTab === 'profile',
        onClick: () => onOpenSupplierTab('profile'),
      },
      {
        id: 'sup-drawer',
        label: 'Menu',
        icon: Menu,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else {
    accentColor = activeView === 'services' ? '#1D4ED8' : '#9E1B32';
    items = [
      {
        id: 'shop',
        label: 'Shop',
        icon: Home,
        active: activeView === 'shop',
        onClick: onSelectHome,
      },
      {
        id: 'services',
        label: 'Services',
        icon: Wrench,
        active: activeView === 'services',
        onClick: onSelectServices,
      },
      {
        id: 'orders',
        label: 'Orders',
        icon: LayoutGrid,
        active: activeView === 'orders',
        onClick: onOpenOrders,
      },
      {
        id: 'bag',
        label: 'Bag',
        icon: ShoppingBag,
        active: false,
        badge: bagCount,
        onClick: onOpenBag,
      },
      {
        id: 'account',
        label: isSignedIn ? 'Account' : 'Sign In',
        icon: UserIcon,
        active: false,
        onClick: onOpenAccountOrAuth,
      },
    ];
  }

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/98 backdrop-blur-md border-t border-[#E5DED3] shadow-[0_-4px_18px_-6px_rgba(23,21,20,0.14)] safe-bottom safe-x"
    >
      <div className="grid grid-cols-5 h-[58px] px-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const hasBadge = typeof item.badge === 'number' && item.badge > 0;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                tapHaptic();
                item.onClick();
              }}
              aria-current={item.active ? 'page' : undefined}
              style={item.active ? { color: accentColor } : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 text-[10px] leading-tight transition-colors cursor-pointer select-none ${
                item.active ? 'font-bold' : 'font-medium text-[#57524C]'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="mobile-bottom-active-bar"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  style={{ backgroundColor: accentColor }}
                  className="absolute inset-x-3 top-0 h-[2.5px] rounded-b-full"
                />
              )}
              <span
                className="relative flex items-center justify-center w-8 h-6 rounded-full transition-colors"
                style={item.active ? { backgroundColor: `${accentColor}16` } : undefined}
              >
                <Icon className={`w-[19px] h-[19px] shrink-0 ${item.active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                {hasBadge && (
                  <span
                    style={{ backgroundColor: accentColor }}
                    className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full text-white text-[9px] font-mono font-bold flex items-center justify-center tabular-nums ring-2 ring-white"
                  >
                    {item.badge! > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
