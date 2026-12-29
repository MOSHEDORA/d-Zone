import type { User } from '../lib/firebase';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  BellRing,
  Bike,
  Check,
  Download,
  Edit3,
  Globe,
  ImagePlus,
  Images,
  Landmark,
  Layers,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  Upload,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAuthError, subscribeRealtimeTopic } from '../lib/firebase';
import { downloadCsv, formatINR, formatShortDate, formatTimestamp } from '../lib/format';
import {
  detectBrowserGps,
  fetchMyVendorLocation,
  upsertVendorLocation,
} from '../lib/geoDispatchClient';
import { getCachedFirestoreImage, uploadAttachedProductImage } from '../lib/imageUpload';
import { fetchMyVendorKyc, subscribeVendorKycByRole } from '../lib/kycClient';
import {
  analyzeProductImageWithPyModel,
  extractUrlWithPyModel,
  trainProductImageWithPyModel,
  type ImageVisionPrediction,
} from '../lib/pyModelClient';
import {
  advanceOrderStatusBySeller,
  closeReturnedCancelledOrderBySeller,
  createProductListing,
  increaseProductStock,
  markPayoutSettled,
  markProductOutOfStock,
  registerSellerCategories,
  requestSellerPayout,
  saveSellerPayoutAccount,
  saveSellerStore,
  saveUserProfile,
  updateProductListing,
  type ProductFormInput,
} from '../lib/storeService';
import {
  dispatchPackedOrderToDelivery,
  fetchDeliveryDispatches,
  fetchOrderCancellations,
  fetchReturnRequests,
  fetchReviews,
  fetchSellerScores,
  recordOrderCancellation,
} from '../lib/commerceOpsClient';
import {
  CATEGORY_ATTRIBUTE_SCHEMAS,
  CATEGORY_TILES,
  getCategoryMeta,
  getProductImages,
  getProductSizeStock,
  getSellerRegisteredCategories,
  inferDefaultVariantMode,
  isSingleVariantOption,
  normalizeCategory,
  SCHEMA_LIMITS,
  VALID_CATEGORIES,
  VALID_CATEGORY_FOCUSES,
  type CustomerReview,
  type DeliveryDispatchRecord,
  type GarmentSize,
  type Order,
  type OrderCancellationRecord,
  type OrderStatus,
  type Payout,
  type PayoutMethod,
  type Product,
  type ProductCategory,
  type ReturnReplacementRequest,
  type SellerCategoryFocus,
  type SellerPayoutAccount,
  type SellerScoreSummary,
  type SellerStore,
  type SettlementCycle,
  type UserProfile,
  type VendorKycRecord,
} from '../types';
import type { ProductAgentDraft } from '../lib/agentClient';
import { fetchOnlineBrandCatalog, type OnlineCatalogItem } from '../lib/onlineCatalogClient';
import {
  buildProductSuggestionPools,
  MAJOR_INDIAN_CITIES,
} from '../lib/suggestionCatalog';
import { AddWithAgentModal } from './AddWithAgentModal';
import { AutocompleteInput, type SuggestionOption } from './AutocompleteInput';
import { CancelOrderModal } from './CancelOrderModal';
import { EmployeeDeliveryDesk } from './EmployeeDeliveryDesk';
import { GlossySurface, GlossyViewTransition } from './GlossySurface';
import { GovernmentProofSection } from './GovernmentProofSection';
import { PartnerApprovalGate } from './PartnerApprovalGate';
import { RegisterSellerCategoryModal } from './RegisterSellerCategoryModal';
import { SellerReturnsTab } from './SellerReturnsTab';
import { SellerReviewsScoreTab } from './SellerReviewsScoreTab';
import { SmartImage } from './SmartImage';
import {
  AnimatedRiderBanner,
  AnimatedStatusBadge,
} from './DeliveryStatusMotion';
import { VendorNearbyAlertsPanel } from './VendorNearbyAlertsPanel';
import {
  readPersistedWorkspaceTab,
  writePersistedWorkspaceTab,
} from '../lib/sessionState';

type SellerTab =
  | 'overview'
  | 'nearby'
  | 'orders'
  | 'delivery'
  | 'returns'
  | 'reviews'
  | 'catalog'
  | 'accounts'
  | 'settings';

const VALID_SELLER_TABS: readonly SellerTab[] = [
  'overview',
  'nearby',
  'orders',
  'delivery',
  'returns',
  'reviews',
  'catalog',
  'accounts',
  'settings',
];

interface SellerDashboardProps {
  firebaseUser: User | null;
  userProfile?: UserProfile | null;
  sellerStore: SellerStore | null;
  loadingStore?: boolean;
  payoutAccount: SellerPayoutAccount | null;
  sellerProducts: Product[];
  sellerOrders: Order[];
  sellerPayouts: Payout[];
  onOpenSellerOnboarding: () => void;
  onOpenRolePicker: () => void;
  onSwitchAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function createInitialProductForm(
  brand = '',
  defaultCategory: ProductCategory = 'Apparel & Fashion',
  defaultStockPincode = ''
): ProductFormInput {
  const inferred = inferDefaultVariantMode(defaultCategory, '', '');
  return {
    title: '',
    brand,
    category: defaultCategory,
    subCategory: '',
    description: '',
    price: 0,
    mrp: 0,
    stockPincode: defaultStockPincode,
    sizes: [inferred.defaultOption],
    sizeStock: { [inferred.defaultOption]: 1 },
    color: '',
    fabric: '',
    attributes: {},
    imageUrls: [],
    status: 'active',
  };
}

const NEXT_ORDER_TRANSITION: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  placed: { next: 'confirmed', label: 'Confirm Order' },
  confirmed: { next: 'packed', label: 'Mark Packed → Delivery Boy' },
};

export function SellerDashboard({
  firebaseUser,
  userProfile,
  sellerStore,
  loadingStore = false,
  payoutAccount,
  sellerProducts,
  sellerOrders,
  sellerPayouts,
  onOpenSellerOnboarding,
  onOpenRolePicker,
  onSwitchAccount,
  onSignOut,
  onNotify,
}: SellerDashboardProps) {
  const [activeTab, setActiveTab] = useState<SellerTab>(() => {
    const saved = readPersistedWorkspaceTab('sellerTab');
    return saved && VALID_SELLER_TABS.includes(saved as SellerTab)
      ? (saved as SellerTab)
      : 'overview';
  });
  useEffect(() => {
    writePersistedWorkspaceTab('sellerTab', activeTab);
  }, [activeTab]);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  // Orders filter & tracking state
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Delivery Boy dispatches, Cancellation reasons, Reviews/Score & Refunds/Replacements
  const [sellerDispatches, setSellerDispatches] = useState<DeliveryDispatchRecord[]>([]);
  const [sellerCancellations, setSellerCancellations] = useState<OrderCancellationRecord[]>([]);
  const [onlineCatalogItems, setOnlineCatalogItems] = useState<OnlineCatalogItem[]>([]);
  const [categorySearchInput, setCategorySearchInput] = useState<string>('Apparel & Fashion');
  const [urlImportInput, setUrlImportInput] = useState('');
  const [fetchingUrlImport, setFetchingUrlImport] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchOnlineBrandCatalog()
      .then((res) => {
        if (active && Array.isArray(res.products)) {
          setOnlineCatalogItems(res.products);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [sellerReviews, setSellerReviews] = useState<CustomerReview[]>([]);
  const [sellerScore, setSellerScore] = useState<SellerScoreSummary | null>(null);
  const [sellerReturns, setSellerReturns] = useState<ReturnReplacementRequest[]>([]);
  const [loadingSellerOps, setLoadingSellerOps] = useState(false);
  const [sellerKyc, setSellerKyc] = useState<VendorKycRecord | null>(null);
  const [loadingSellerKyc, setLoadingSellerKyc] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const syncedFirestoreRef = useRef<Set<string>>(new Set());

  // Catalog form state
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<ProductFormInput>(() => createInitialProductForm());
  useEffect(() => {
    setCategorySearchInput(productForm.category);
  }, [productForm.category]);
  const [variantModeTouched, setVariantModeTouched] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productSaveError, setProductSaveError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingProgress, setUploadingProgress] = useState('');
  const [imageUploadError, setImageUploadError] = useState('');
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [visionSuggestion, setVisionSuggestion] = useState<ImageVisionPrediction | null>(null);
  const [lastUploadedPreviewUrl, setLastUploadedPreviewUrl] = useState('');
  const [lastUploadedFileName, setLastUploadedFileName] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showRegisterCategoryModal, setShowRegisterCategoryModal] = useState(false);
  const [extraRegisteredCats, setExtraRegisteredCats] = useState<ProductCategory[]>([]);
  const [selectedStockCategory, setSelectedStockCategory] = useState<'all' | ProductCategory>(() => {
    const saved = readPersistedWorkspaceTab('sellerStockCategory');
    if (saved && (saved === 'all' || (VALID_CATEGORIES as readonly string[]).includes(saved))) {
      return saved as 'all' | ProductCategory;
    }
    return 'all';
  });
  useEffect(() => {
    writePersistedWorkspaceTab('sellerStockCategory', selectedStockCategory);
  }, [selectedStockCategory]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Payout account & withdrawal state (real user data only)
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountLast4, setAccountLast4] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [settlementCycle, setSettlementCycle] = useState<SettlementCycle>('T+2 Days');
  const [savingBank, setSavingBank] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<PayoutMethod>('Bank Transfer');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [requestingPayout, setRequestingPayout] = useState(false);

  // Store settings state
  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [categoryFocus, setCategoryFocus] = useState<SellerCategoryFocus>(
    'Multi-Category Superstore'
  );
  const [categoryFocusInput, setCategoryFocusInput] = useState<string>(
    'Multi-Category Superstore'
  );
  useEffect(() => {
    setCategoryFocusInput(categoryFocus);
  }, [categoryFocus]);
  const [storeAddressLine, setStoreAddressLine] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [storePostalCode, setStorePostalCode] = useState('');
  const [sellerLocationPostalCode, setSellerLocationPostalCode] = useState('');
  const [savingStore, setSavingStore] = useState(false);

  // Seller personal user profile state
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddressLine, setProfileAddressLine] = useState('');
  const [profileCity, setProfileCity] = useState('');
  const [profilePostalCode, setProfilePostalCode] = useState('');
  const [savingUserProfile, setSavingUserProfile] = useState(false);
  const [locatingProfileGps, setLocatingProfileGps] = useState(false);

  // Smart auto-detection: switch between Single Variant (Free Size / Standard) and Multi-Size
  // as the seller enters a title, sub-category, or changes category on a new product.
  useEffect(() => {
    if (!showProductForm || editingProductId || variantModeTouched) return;
    const inferred = inferDefaultVariantMode(
      productForm.category,
      productForm.title,
      productForm.subCategory
    );
    setProductForm((prev) => {
      const currentTotal = Math.max(
        1,
        prev.sizes.reduce((sum, sz) => sum + Math.max(0, Math.floor(Number(prev.sizeStock[sz]) || 0)), 0)
      );
      if (inferred.singleVariant) {
        if (prev.sizes.length === 1 && prev.sizes[0] === inferred.defaultOption) {
          return prev;
        }
        return {
          ...prev,
          sizes: [inferred.defaultOption],
          sizeStock: { [inferred.defaultOption]: currentTotal },
        };
      }
      // If switching back to a multi-variant category/item while still on auto single-variant default
      if (prev.sizes.length === 1 && isSingleVariantOption(prev.sizes[0])) {
        return {
          ...prev,
          sizes: [inferred.defaultOption],
          sizeStock: { [inferred.defaultOption]: currentTotal },
        };
      }
      return prev;
    });
  }, [
    showProductForm,
    editingProductId,
    variantModeTouched,
    productForm.category,
    productForm.title,
    productForm.subCategory,
  ]);

  useEffect(() => {
    if (payoutAccount) {
      setBeneficiaryName(payoutAccount.beneficiaryName);
      setBankName(payoutAccount.bankName);
      setAccountLast4(payoutAccount.accountLast4);
      setIfscCode(payoutAccount.ifscCode);
      setUpiId(payoutAccount.upiId);
      setGstNumber(payoutAccount.gstNumber);
      setSettlementCycle(payoutAccount.settlementCycle);
    } else if (firebaseUser?.displayName) {
      setBeneficiaryName(firebaseUser.displayName);
    }
  }, [payoutAccount, firebaseUser]);

  useEffect(() => {
    if (sellerStore) {
      setStoreName(sellerStore.storeName);
      setTagline(sellerStore.tagline);
      setCategoryFocus(sellerStore.categoryFocus);
      setStoreAddressLine(sellerStore.addressLine || '');
      setStoreCity(sellerStore.city);
      setStorePostalCode(sellerStore.postalCode || '');
    }
  }, [sellerStore]);

  useEffect(() => {
    if (userProfile) {
      setProfileDisplayName(userProfile.displayName || '');
      setProfilePhone(userProfile.phone || '');
      setProfileAddressLine(userProfile.addressLine || '');
      setProfileCity(userProfile.city || '');
      setProfilePostalCode(userProfile.postalCode || '');
    } else if (firebaseUser) {
      setProfileDisplayName(firebaseUser.displayName || '');
    }
  }, [userProfile, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    void fetchMyVendorLocation('seller')
      .then((loc) => {
        if (active && loc?.postalCode) {
          setSellerLocationPostalCode(loc.postalCode.replace(/\s+/g, '').trim());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const defaultSellerPincode = useMemo(() => {
    return (
      storePostalCode.replace(/\s+/g, '').trim() ||
      sellerLocationPostalCode ||
      (sellerStore?.postalCode || '').replace(/\s+/g, '').trim() ||
      (userProfile?.postalCode || '').replace(/\s+/g, '').trim()
    );
  }, [storePostalCode, sellerLocationPostalCode, sellerStore?.postalCode, userProfile?.postalCode]);

  const loadSellerOps = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingSellerOps(true);
    try {
      const [dispatches, cancellations, reviews, scoresMap, returns] = await Promise.all([
        fetchDeliveryDispatches('seller').catch(() => [] as DeliveryDispatchRecord[]),
        fetchOrderCancellations('seller').catch(() => [] as OrderCancellationRecord[]),
        fetchReviews({ sellerId: firebaseUser.uid }).catch(() => [] as CustomerReview[]),
        fetchSellerScores().catch(() => ({} as Record<string, SellerScoreSummary>)),
        fetchReturnRequests('seller').catch(() => [] as ReturnReplacementRequest[]),
      ]);
      setSellerDispatches(dispatches);
      setSellerCancellations(cancellations);
      setSellerReviews(reviews);
      setSellerScore(scoresMap[firebaseUser.uid] || null);
      setSellerReturns(returns);
    } finally {
      setLoadingSellerOps(false);
    }
  }, [firebaseUser]);

  const registeredCategories = useMemo<ProductCategory[]>(() => {
    const base = getSellerRegisteredCategories(sellerStore, sellerProducts);
    const merged = [...base];
    for (const c of extraRegisteredCats) {
      if (!merged.includes(c)) merged.push(c);
    }
    return merged;
  }, [sellerStore, sellerProducts, extraRegisteredCats]);

  const stockByCategory = useMemo(() => {
    const tileMap = new Map(CATEGORY_TILES.map((t) => [t.id, t]));
    return registeredCategories.map((cat) => {
      const items = sellerProducts.filter((p) => normalizeCategory(p.category) === cat);
      const totalUnits = items.reduce((s, p) => s + Math.max(0, Number(p.stock) || 0), 0);
      const activeCount = items.filter((p) => p.status === 'active' && p.stock > 0).length;
      const outOfStockCount = items.filter((p) => p.stock <= 0).length;
      const stockValue = items.reduce(
        (s, p) => s + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.price) || 0),
        0
      );
      return {
        category: cat,
        tile: tileMap.get(cat) || null,
        products: items,
        totalUnits,
        activeCount,
        outOfStockCount,
        stockValue,
      };
    });
  }, [registeredCategories, sellerProducts]);

  const totalInventoryUnits = useMemo(
    () => sellerProducts.reduce((s, p) => s + Math.max(0, Number(p.stock) || 0), 0),
    [sellerProducts]
  );

  const isSellerApproved = sellerKyc?.status === 'verified';

  useEffect(() => {
    if (!firebaseUser) {
      setSellerKyc(null);
      setLoadingSellerKyc(false);
      return;
    }
    setLoadingSellerKyc(true);
    const unsub = subscribeVendorKycByRole(
      firebaseUser.uid,
      'seller',
      (rec) => setSellerKyc(rec),
      () => setLoadingSellerKyc(false)
    );
    return unsub;
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || !sellerStore || !isSellerApproved) return;
    void loadSellerOps();
    const sellerCats = Array.from(
      new Set([
        ...registeredCategories,
        sellerStore.categoryFocus,
        ...sellerProducts.map((p) => String(p.category || '')),
      ].filter(Boolean))
    );
    void upsertVendorLocation({
      vendorType: 'seller',
      businessName: sellerStore.storeName,
      ownerName: firebaseUser.displayName || sellerStore.storeName,
      categories: sellerCats,
      city: sellerStore.city,
      isOnline: true,
    }).catch(() => {});

    return subscribeRealtimeTopic(['delivery', 'returns', 'orders', 'reviews'], () => {
      void loadSellerOps();
    }, 10000);
  }, [firebaseUser, sellerStore, sellerProducts, registeredCategories, loadSellerOps, isSellerApproved]);

  const dispatchByOrderId = useMemo(() => {
    const map = new Map<string, DeliveryDispatchRecord>();
    for (const d of sellerDispatches) {
      if (d.sourceType === 'marketplace') {
        map.set(d.orderId, d);
      }
    }
    return map;
  }, [sellerDispatches]);

  const cancellationByOrderId = useMemo(() => {
    const map = new Map<string, OrderCancellationRecord>();
    for (const c of sellerCancellations) {
      map.set(c.orderId, c);
    }
    return map;
  }, [sellerCancellations]);

  // Overlay live Delivery Boy stages immediately (Seller cannot close delivered directly)
  const effectiveOrders = useMemo(() => {
    return sellerOrders.map((ord) => {
      const disp = dispatchByOrderId.get(ord.orderId);
      if (!disp || ord.status === 'cancelled') return ord;
      let status: OrderStatus = ord.status;
      if (disp.stage === 'closed_cancelled') {
        status = 'cancelled';
      } else if (disp.stage === 'returned_to_seller') {
        status = 'returned_to_seller';
      } else if (disp.stage === 'returning_to_seller') {
        status = 'returning_to_seller';
      } else if (disp.stage === 'delivered') {
        status = 'delivered';
      } else if (
        (disp.stage === 'taken' ||
          disp.stage === 'handed_to_hub' ||
          disp.stage === 'in_transit_hub' ||
          disp.stage === 'at_dest_hub' ||
          disp.stage === 'hub_out_for_delivery') &&
        (ord.status === 'packed' || ord.status === 'confirmed')
      ) {
        status = 'shipped';
      }
      return {
        ...ord,
        status,
        trackingCode: disp.trackingCode || ord.trackingCode,
      };
    });
  }, [sellerOrders, dispatchByOrderId]);

  const pendingReturnsCount = useMemo(
    () => sellerReturns.filter((r) => r.status !== 'completed' && r.status !== 'rejected').length,
    [sellerReturns]
  );

  // Financial & Sales Analytics derived live from Firestore orders + Delivery Boy sync + payouts
  const analytics = useMemo(() => {
    const validOrders = effectiveOrders.filter((o) => o.status !== 'cancelled');
    const deliveredOrders = effectiveOrders.filter((o) => o.status === 'delivered');
    const activeOrders = effectiveOrders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    );

    const grossSales = validOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalCommission = validOrders.reduce((sum, o) => sum + o.platformFee, 0);
    const totalNetEarnings = validOrders.reduce((sum, o) => sum + o.sellerNetAmount, 0);
    const deliveredNetEarnings = deliveredOrders.reduce((sum, o) => sum + o.sellerNetAmount, 0);
    const pendingEscrow = totalNetEarnings - deliveredNetEarnings;
    const unitsSold = validOrders.reduce((sum, o) => sum + o.quantity, 0);

    const withdrawnTotal = sellerPayouts.reduce((sum, p) => sum + p.amount, 0);
    const settledPayouts = sellerPayouts
      .filter((p) => p.status === 'settled')
      .reduce((sum, p) => sum + p.amount, 0);
    const availableBalance = Math.max(0, totalNetEarnings - withdrawnTotal);

    const byDateMap = new Map<string, { day: string; gross: number; net: number; orders: number }>();
    for (const ord of [...validOrders].reverse()) {
      const label = formatShortDate(ord.createdAt);
      const curr = byDateMap.get(label) || { day: label, gross: 0, net: 0, orders: 0 };
      curr.gross += ord.totalAmount;
      curr.net += ord.sellerNetAmount;
      curr.orders += 1;
      byDateMap.set(label, curr);
    }
    const dailySeries = Array.from(byDateMap.values());

    const productRevenueMap = new Map<string, { name: string; revenue: number; units: number }>();
    for (const ord of validOrders) {
      const key = ord.productTitle.slice(0, 22);
      const curr = productRevenueMap.get(key) || { name: key, revenue: 0, units: 0 };
      curr.revenue += ord.totalAmount;
      curr.units += ord.quantity;
      productRevenueMap.set(key, curr);
    }
    const topProductsChart = Array.from(productRevenueMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      grossSales,
      totalCommission,
      totalNetEarnings,
      deliveredNetEarnings,
      pendingEscrow,
      unitsSold,
      activeOrdersCount: activeOrders.length,
      deliveredOrdersCount: deliveredOrders.length,
      withdrawnTotal,
      settledPayouts,
      availableBalance,
      dailySeries,
      topProductsChart,
    };
  }, [effectiveOrders, sellerPayouts]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return effectiveOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        o.productTitle.toLowerCase().includes(q) ||
        o.shippingCity.toLowerCase().includes(q)
      );
    });
  }, [effectiveOrders, orderStatusFilter, orderSearch]);

  if (firebaseUser && loadingStore && !sellerStore) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-[#E7E3DC] p-8 sm:p-10 text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-[#9E1B32] animate-spin mx-auto" />
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9E1B32]">
            Restoring Seller Hub
          </p>
          <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
            Loading your Seller Store &amp; verification status...
          </h2>
          <p className="text-xs text-[#6A625A]">
            Please wait a moment while we resume where you left off.
          </p>
        </div>
      </main>
    );
  }

  if (!firebaseUser || !sellerStore) {
    return (
      <main className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24">
        <GlossySurface className="max-w-xl mx-auto bg-white border border-[#E7E3DC] p-6 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9E1B32] mb-2">
            D-Zone Seller Partner Portal
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold text-[#171514] leading-tight mb-4">
            Open your D-Zone Seller Hub
          </h1>
          <p className="text-sm text-[#57524C] leading-relaxed mb-6">
            List products across apparel, electronics, groceries &amp; kirana, home, beauty, and
            fitness — manage real-time stock by size or pack, dispatch orders with tracking codes,
            monitor analytics, and settle earnings directly to your bank or UPI account.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 mb-6 border-y border-[#EFECE6] text-xs">
            <div>
              <p className="font-semibold text-[#171514] mb-1">8% Flat Fee</p>
              <p className="text-[#6A625A]">Transparent partner commission with zero listing cost.</p>
            </div>
            <div>
              <p className="font-semibold text-[#171514] mb-1">Live Sync</p>
              <p className="text-[#6A625A]">
                Orders and stock sync across phone, tablet &amp; desktop via Firebase.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#171514] mb-1">Direct Payouts</p>
              <p className="text-[#6A625A]">Instant UPI or T+2 bank settlement ledger.</p>
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={onOpenSellerOnboarding}
            className="gloss-btn w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium cursor-pointer"
          >
            <Store className="w-4 h-4" />
            <span>{firebaseUser ? 'Register Seller Store' : 'Sign In & Register as Seller'}</span>
          </motion.button>
        </GlossySurface>
      </main>
    );
  }

  if (loadingSellerKyc || !isSellerApproved) {
    return (
      <PartnerApprovalGate
        role="seller"
        businessName={sellerStore.storeName}
        legalName={firebaseUser.displayName || sellerStore.storeName}
        city={sellerStore.city}
        categoriesLabel={registeredCategories.join(', ')}
        accountEmail={firebaseUser.email || ''}
        kycRecord={sellerKyc}
        loading={loadingSellerKyc}
        onRefresh={async () => {
          const res = await fetchMyVendorKyc();
          setSellerKyc(res.seller);
          if (res.seller?.status === 'verified') {
            onNotify('Your Seller Store has been approved by Admin! Welcome to Seller Hub.');
          } else {
            onNotify('Still waiting for Admin approval. We will unlock access automatically once approved.');
          }
        }}
        onKycUpdated={(rec) => setSellerKyc(rec)}
        onEditDetails={onOpenSellerOnboarding}
        onOpenRolePicker={onOpenRolePicker}
        onSignOut={() => void onSignOut()}
        onNotify={onNotify}
      />
    );
  }

  const handleOpenCreateProduct = (preselectedCategory?: ProductCategory) => {
    const targetCat: ProductCategory =
      preselectedCategory ||
      (selectedStockCategory !== 'all' ? selectedStockCategory : registeredCategories[0]) ||
      'Apparel & Fashion';
    setEditingProductId(null);
    setVariantModeTouched(false);
    setUploadingProgress('');
    setImageUploadError('');
    setProductSaveError('');
    setVisionSuggestion(null);
    setLastUploadedPreviewUrl('');
    setLastUploadedFileName('');
    setCategorySearchInput(targetCat);
    setProductForm(
      createInitialProductForm(sellerStore.storeName, targetCat, defaultSellerPincode)
    );
    setShowProductForm(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProductId(prod.productId);
    setVariantModeTouched(true);
    setUploadingProgress('');
    setImageUploadError('');
    setProductSaveError('');
    setVisionSuggestion(null);
    setLastUploadedPreviewUrl('');
    setLastUploadedFileName('');
    const existingSizeStock = getProductSizeStock(prod);
    const existingImages = getProductImages(prod);
    setProductForm({
      title: prod.title,
      brand: prod.brand,
      category: normalizeCategory(prod.category),
      subCategory: prod.subCategory,
      description: prod.description,
      price: prod.price,
      mrp: prod.mrp,
      stockPincode: prod.stockPincode || prod.sellerPostalCode || defaultSellerPincode,
      sizes: prod.sizes,
      sizeStock: existingSizeStock,
      color: prod.color,
      fabric: prod.fabric,
      attributes: prod.attributes || {},
      imageUrls: existingImages,
      status: prod.status,
    });
    setShowProductForm(true);
  };

  const handleAttachImageFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || !firebaseUser) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remainingSlots = SCHEMA_LIMITS.MAX_PRODUCT_IMAGES - productForm.imageUrls.length;
    if (remainingSlots <= 0) {
      setImageUploadError(
        `Maximum ${SCHEMA_LIMITS.MAX_PRODUCT_IMAGES} product photos allowed per listing. Remove one to add another.`
      );
      return;
    }

    const batch = files.slice(0, remainingSlots);
    const skippedCount = files.length - batch.length;
    setImageUploadError('');
    setUploadingImage(true);

    const newRefs: string[] = [];
    const errors: string[] = [];
    let firstPreviewDataUrl = '';
    const firstFileName = batch[0]?.name || '';

    try {
      for (let i = 0; i < batch.length; i++) {
        setUploadingProgress(`Uploading photo ${i + 1} of ${batch.length}...`);
        try {
          const uploaded = await uploadAttachedProductImage(firebaseUser.uid, batch[i]);
          newRefs.push(uploaded.imageRef);
          if (!firstPreviewDataUrl && uploaded.previewDataUrl) {
            firstPreviewDataUrl = uploaded.previewDataUrl;
          }
        } catch (err) {
          errors.push(
            `${batch[i].name}: ${err instanceof Error ? err.message : 'Unable to attach file.'}`
          );
        }
      }

      if (newRefs.length > 0) {
        setProductForm((prev) => ({
          ...prev,
          imageUrls: [...prev.imageUrls, ...newRefs].slice(0, SCHEMA_LIMITS.MAX_PRODUCT_IMAGES),
        }));
        onNotify(
          `${newRefs.length} product ${newRefs.length === 1 ? 'photo' : 'photos'} attached and synced to Firebase.`
        );
      }

      if (firstPreviewDataUrl) {
        setLastUploadedPreviewUrl(firstPreviewDataUrl);
        setLastUploadedFileName(firstFileName);
        void runVisionAnalysisOnDataUrl(firstPreviewDataUrl, firstFileName, true);
      }

      if (errors.length > 0) {
        setImageUploadError(errors[0]);
      } else if (skippedCount > 0) {
        setImageUploadError(
          `Attached ${batch.length} photos (max ${SCHEMA_LIMITS.MAX_PRODUCT_IMAGES} per listing; ${skippedCount} skipped).`
        );
      }
    } finally {
      setUploadingImage(false);
      setUploadingProgress('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const applyVisionPredictionToForm = (pred: ImageVisionPrediction, overwriteExisting = false) => {
    const hasValidCat = Boolean(pred.category && pred.category.trim());
    const predCat = hasValidCat ? normalizeCategory(pred.category) : null;
    if (predCat && !pred.needsProductDetails) {
      setCategorySearchInput(predCat);
    }
    setProductForm((prev) => {
      const nextColor =
        pred.color &&
        (overwriteExisting || !prev.color.trim() || prev.color.trim().toLowerCase() === 'standard')
          ? pred.color
          : prev.color;
      const nextFabric =
        pred.fabric &&
        (overwriteExisting || !prev.fabric.trim() || prev.fabric.trim().toLowerCase() === 'standard')
          ? pred.fabric
          : prev.fabric;
      const nextSub =
        pred.subCategory && (overwriteExisting || !prev.subCategory.trim())
          ? pred.subCategory
          : prev.subCategory;
      const nextTitle =
        pred.suggestedTitle && (overwriteExisting || !prev.title.trim())
          ? pred.suggestedTitle
          : prev.title;
      const nextDesc =
        pred.suggestedDescription && (overwriteExisting || prev.description.trim().length < 10)
          ? pred.suggestedDescription
          : prev.description;
      const nextCat =
        predCat && !pred.needsProductDetails && (overwriteExisting || !prev.title.trim())
          ? predCat
          : prev.category;
      const nextAttrs = { ...(prev.attributes || {}) };
      if (pred.pattern && (overwriteExisting || !nextAttrs.pattern)) {
        nextAttrs.pattern = pred.pattern;
      }

      let nextSizes = prev.sizes;
      let nextSizeStock = prev.sizeStock;
      if (!editingProductId && !variantModeTouched && !pred.needsProductDetails && pred.defaultOption) {
        const keepQty = Math.max(
          1,
          prev.sizes.reduce(
            (s, sz) => s + Math.max(0, Math.floor(Number(prev.sizeStock[sz]) || 0)),
            0
          )
        );
        const opt = pred.defaultOption as GarmentSize;
        nextSizes = [opt];
        nextSizeStock = { [opt]: keepQty };
      }

      return {
        ...prev,
        category: nextCat,
        subCategory: nextSub,
        color: nextColor,
        fabric: nextFabric,
        title: nextTitle,
        description: nextDesc,
        attributes: nextAttrs,
        sizes: nextSizes,
        sizeStock: nextSizeStock,
      };
    });
  };

  const runVisionAnalysisOnDataUrl = async (
    imageData: string,
    fileName = '',
    autoFillBlank = true
  ) => {
    if (!imageData) return;
    setAnalyzingImage(true);
    try {
      const pred = await analyzeProductImageWithPyModel({
        imageData,
        fileName,
        hintText: [productForm.title, productForm.subCategory].filter(Boolean).join(' ').trim(),
      });
      setVisionSuggestion(pred);
      if (autoFillBlank) {
        applyVisionPredictionToForm(pred, false);
        if (pred.needsProductDetails) {
          onNotify(
            pred.message ||
              `Detected color ${pred.color || 'from photo'}. Enter the product title & category manually.`
          );
        } else if (pred.isApparel) {
          onNotify(
            `DORA Vision suggested: ${pred.color} · ${pred.fabric} · ${pred.clothType} (${Math.round(
              pred.confidence * 100
            )}% confidence).`
          );
        } else {
          onNotify(
            pred.message ||
              `DORA Vision detected ${pred.color} ${pred.clothType || pred.subCategory} (${pred.category}).`
          );
        }
      }
    } catch {
      // Optional AI suggestion never blocks image attachment
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSetCoverImage = (idx: number) => {
    if (idx <= 0) return;
    setProductForm((prev) => {
      if (idx >= prev.imageUrls.length) return prev;
      const next = [...prev.imageUrls];
      const [chosen] = next.splice(idx, 1);
      next.unshift(chosen);
      return { ...prev, imageUrls: next };
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProductForm((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
    }));
  };

  const formCategoryMeta = getCategoryMeta(productForm.category);
  const formVariantInference = inferDefaultVariantMode(
    productForm.category,
    productForm.title,
    productForm.subCategory
  );
  const isFormSingleVariant =
    productForm.sizes.length === 1 && isSingleVariantOption(productForm.sizes[0]);
  const activeSingleVariantOption: GarmentSize = isFormSingleVariant
    ? productForm.sizes[0]
    : formVariantInference.defaultOption === 'Free Size'
      ? 'Free Size'
      : 'Standard';
  const formVariantOptions = Array.from(
    new Set<GarmentSize>([...formCategoryMeta.variants, ...productForm.sizes])
  );
  const formTotalStock = productForm.sizes.reduce(
    (sum, sz) => sum + Math.max(0, Math.floor(Number(productForm.sizeStock[sz]) || 0)),
    0
  );

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (productForm.imageUrls.length === 0) {
      setImageUploadError('Please attach at least one real product photo before publishing.');
      return;
    }
    setProductSaveError('');
    setSavingProduct(true);
    try {
      if (editingProductId) {
        await updateProductListing(editingProductId, sellerStore.storeName, productForm);
        onNotify(`Updated "${productForm.title}" across all devices.`);
      } else {
        const result = await createProductListing(
          firebaseUser.uid,
          sellerStore.storeName,
          productForm
        );
        if (result.restocked) {
          onNotify(
            `Restocked existing "${productForm.title}" — total stock increased to ${result.totalStock}.`
          );
        } else {
          onNotify(`Published "${productForm.title}" live on D-Zone.`);
        }
      }
      // Train DORA Python Vision model on confirmed seller photo + labels
      const trainImgData =
        lastUploadedPreviewUrl ||
        (productForm.imageUrls[0] ? getCachedFirestoreImage(productForm.imageUrls[0]) || '' : '');
      if (trainImgData && trainImgData.startsWith('data:image/')) {
        void trainProductImageWithPyModel({
          imageData: trainImgData,
          color: productForm.color,
          fabric: productForm.fabric,
          subCategory: productForm.subCategory,
          title: productForm.title,
        });
      }

      // Auto-register the product's category on the seller store if not yet registered
      if (!registeredCategories.includes(productForm.category)) {
        const nextCats = [...registeredCategories, productForm.category];
        setExtraRegisteredCats((prev) =>
          prev.includes(productForm.category) ? prev : [...prev, productForm.category]
        );
        void registerSellerCategories(sellerStore, nextCats).catch(() => {});
      }
      setShowProductForm(false);
      setEditingProductId(null);
      setUploadingProgress('');
      setImageUploadError('');
      setProductSaveError('');
    } catch (err) {
      const msg = formatAuthError(err);
      setProductSaveError(msg);
      onNotify(msg);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleApplyAgentDraft = (rawDraft: ProductAgentDraft) => {
    const nextCategory = rawDraft.category || productForm.category || 'Apparel & Fashion';
    const inferred = inferDefaultVariantMode(
      nextCategory,
      rawDraft.title ?? productForm.title,
      rawDraft.subCategory ?? productForm.subCategory
    );
    const nextSizes: GarmentSize[] =
      rawDraft.sizes && rawDraft.sizes.length > 0
        ? rawDraft.sizes
        : [inferred.defaultOption];
    const nextSizeStock: Record<string, number> = {};
    for (const sz of nextSizes) {
      nextSizeStock[sz] = rawDraft.sizeStock?.[sz] ?? productForm.sizeStock[sz] ?? 1;
    }

    const nextImages =
      rawDraft.imageUrls && rawDraft.imageUrls.length > 0
        ? rawDraft.imageUrls
        : productForm.imageUrls;

    setActiveTab('catalog');
    setEditingProductId(null);
    setVariantModeTouched(Boolean(rawDraft.sizes && rawDraft.sizes.length > 0));
    setProductForm((prev) => ({
      ...prev,
      title: rawDraft.title ?? prev.title,
      brand: rawDraft.brand ?? (prev.brand || sellerStore?.storeName || ''),
      category: nextCategory,
      subCategory: rawDraft.subCategory ?? prev.subCategory,
      description: rawDraft.description ?? prev.description,
      price: rawDraft.price ?? prev.price,
      mrp: rawDraft.mrp ?? rawDraft.price ?? prev.mrp,
      color: rawDraft.color ?? prev.color,
      fabric: rawDraft.fabric ?? prev.fabric,
      attributes: rawDraft.attributes
        ? { ...(prev.attributes || {}), ...rawDraft.attributes }
        : prev.attributes || {},
      sizes: nextSizes,
      sizeStock: nextSizeStock,
      imageUrls: nextImages,
      status: 'active',
    }));
    setProductSaveError('');
    setImageUploadError('');
    setShowProductForm(true);
    onNotify(
      nextImages.length > 0
        ? 'Agent filled your product form with photos — review and publish!'
        : 'Agent categorized and filled your product form — attach a product photo and publish!'
    );
  };

  const handleAutofillFromUrl = async () => {
    const cleanUrl = urlImportInput.trim();
    if (!cleanUrl || fetchingUrlImport) return;
    setFetchingUrlImport(true);
    setProductSaveError('');
    setImageUploadError('');
    try {
      const extracted = await extractUrlWithPyModel(cleanUrl, 'product', true);
      if (extracted.loginWall) {
        setProductSaveError(
          'That social link is login-gated. Please use a public product or Instagram post URL.'
        );
        return;
      }

      const uploadedRefs: string[] = [];
      const fetchedList =
        extracted.fetchedImages && extracted.fetchedImages.length > 0
          ? extracted.fetchedImages
          : extracted.fetchedImage
            ? [extracted.fetchedImage]
            : [];

      for (const img of fetchedList.slice(0, SCHEMA_LIMITS.MAX_PRODUCT_IMAGES)) {
        try {
          const cleanMime =
            img.mimeType === 'image/png' || img.mimeType === 'image/webp'
              ? img.mimeType
              : 'image/jpeg';
          const ext = cleanMime === 'image/png' ? 'png' : cleanMime === 'image/webp' ? 'webp' : 'jpg';
          const binary = window.atob(img.base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const file = new File([bytes], `url-import-${uploadedRefs.length + 1}.${ext}`, {
            type: cleanMime,
          });
          const uploaded = await uploadAttachedProductImage(firebaseUser.uid, file);
          uploadedRefs.push(uploaded.imageRef);
        } catch {
          // Skip failed candidate image
        }
      }

      const nextCat = VALID_CATEGORIES.includes(extracted.category as ProductCategory)
        ? (extracted.category as ProductCategory)
        : productForm.category || 'Apparel & Fashion';
      setCategorySearchInput(nextCat);

      handleApplyAgentDraft({
        title: extracted.title || productForm.title,
        brand: extracted.brand || productForm.brand,
        category: nextCat,
        subCategory: extracted.subCategory || productForm.subCategory,
        description: extracted.description || productForm.description,
        price: extracted.price ?? productForm.price,
        mrp: extracted.mrp ?? extracted.price ?? productForm.mrp,
        color: extracted.color || productForm.color,
        fabric: extracted.fabric || productForm.fabric,
        attributes: extracted.attributes || productForm.attributes,
        imageUrls: uploadedRefs.length > 0 ? uploadedRefs : productForm.imageUrls,
      });

      setUrlImportInput('');
      onNotify(
        uploadedRefs.length > 0
          ? `Autofilled "${extracted.title}" with ${uploadedRefs.length} image(s) and trained DORA!`
          : `Autofilled "${extracted.title}" from URL and trained DORA (attach photo(s) below if none were exposed).`
      );
    } catch (err) {
      setProductSaveError(err instanceof Error ? err.message : 'Could not fetch URL.');
    } finally {
      setFetchingUrlImport(false);
    }
  };

  const handlePublishAgentProduct = async (rawDraft: ProductAgentDraft) => {
    const imageUrls = Array.isArray(rawDraft.imageUrls)
      ? rawDraft.imageUrls.filter((u) => typeof u === 'string' && u.trim().length > 0)
      : [];
    if (imageUrls.length === 0) {
      throw new Error('Please attach at least one product photo in the chat before publishing.');
    }

    const title = (rawDraft.title || '').trim();
    const price = Number(rawDraft.price);
    if (!title || !Number.isFinite(price) || price <= 0) {
      throw new Error('Product title and a valid selling price are required before publishing.');
    }

    const nextCategory = rawDraft.category || 'Apparel & Fashion';
    const inferred = inferDefaultVariantMode(nextCategory, title, rawDraft.subCategory || '');
    const sizes: GarmentSize[] =
      rawDraft.sizes && rawDraft.sizes.length > 0
        ? rawDraft.sizes
        : [inferred.defaultOption];

    const sizeStock: Record<string, number> = {};
    let totalQty = 0;
    for (const sz of sizes) {
      const qty = Math.max(0, Math.floor(Number(rawDraft.sizeStock?.[sz]) || 0));
      sizeStock[sz] = qty;
      totalQty += qty;
    }
    if (totalQty <= 0) {
      throw new Error('Please specify available stock quantity (at least 1 unit).');
    }

    const mrpCandidate = Number(rawDraft.mrp);
    const payload: ProductFormInput = {
      title,
      brand: (rawDraft.brand || sellerStore.storeName || '').trim() || sellerStore.storeName,
      category: nextCategory,
      subCategory: (rawDraft.subCategory || 'General').trim(),
      description: (rawDraft.description || '').trim(),
      price,
      mrp: Number.isFinite(mrpCandidate) && mrpCandidate >= price ? mrpCandidate : price,
      color: (rawDraft.color || 'Standard').trim(),
      fabric: (rawDraft.fabric || 'Standard').trim(),
      attributes: rawDraft.attributes || {},
      sizes,
      sizeStock,
      imageUrls,
      status: 'active',
    };

    const result = await createProductListing(firebaseUser.uid, sellerStore.storeName, payload);
    setActiveTab('catalog');
    setShowProductForm(false);
    setEditingProductId(null);
    if (result.restocked) {
      onNotify(
        `Restocked existing "${payload.title}" — total stock increased to ${result.totalStock}.`
      );
    } else {
      onNotify(`Published "${payload.title}" live on D-Zone.`);
    }
  };

  const switchToSingleVariantMode = (preferredOption?: 'Free Size' | 'Standard') => {
    setVariantModeTouched(true);
    setProductForm((prev) => {
      const inferred = inferDefaultVariantMode(prev.category, prev.title, prev.subCategory);
      const targetOption: GarmentSize =
        preferredOption ||
        (inferred.defaultOption === 'Free Size' || prev.category === 'Apparel & Fashion'
          ? 'Free Size'
          : 'Standard');
      const currentTotal = Math.max(
        1,
        prev.sizes.reduce((sum, sz) => sum + Math.max(0, Math.floor(Number(prev.sizeStock[sz]) || 0)), 0)
      );
      return {
        ...prev,
        sizes: [targetOption],
        sizeStock: { [targetOption]: currentTotal },
      };
    });
  };

  const switchToMultiVariantMode = () => {
    setVariantModeTouched(true);
    setProductForm((prev) => {
      const meta = getCategoryMeta(prev.category);
      const nonSingleChoices = meta.variants.filter((v) => !isSingleVariantOption(v));
      const starter: GarmentSize = nonSingleChoices[0] || meta.variants[0] || 'Standard';
      const currentTotal = Math.max(
        1,
        prev.sizes.reduce((sum, sz) => sum + Math.max(0, Math.floor(Number(prev.sizeStock[sz]) || 0)), 0)
      );
      return {
        ...prev,
        sizes: [starter],
        sizeStock: { [starter]: currentTotal },
      };
    });
  };

  const toggleFormSize = (sz: GarmentSize) => {
    setVariantModeTouched(true);
    setProductForm((prev) => {
      const exists = prev.sizes.includes(sz);
      if (exists && prev.sizes.length === 1) return prev;
      if (!exists && prev.sizes.length >= 10) return prev;
      const nextSizes = exists ? prev.sizes.filter((s) => s !== sz) : [...prev.sizes, sz];
      const nextSizeStock = { ...prev.sizeStock };
      if (exists) {
        delete nextSizeStock[sz];
      } else if ((nextSizeStock[sz] || 0) <= 0) {
        nextSizeStock[sz] = 1;
      }
      return {
        ...prev,
        sizes: nextSizes,
        sizeStock: nextSizeStock,
      };
    });
  };

  const updateFormSizeStock = (sz: GarmentSize, rawQty: number) => {
    const cleanQty = Math.min(100000, Math.max(0, Math.floor(Number.isFinite(rawQty) ? rawQty : 0)));
    setProductForm((prev) => ({
      ...prev,
      sizeStock: {
        ...prev.sizeStock,
        [sz]: cleanQty,
      },
    }));
  };

  const handleAdvanceOrder = async (order: Order, nextStatus: OrderStatus) => {
    setUpdatingOrderId(order.orderId);
    try {
      const defaultTracking =
        nextStatus === 'shipped' || nextStatus === 'packed'
          ? trackingDrafts[order.orderId] ||
            `DZX${order.orderNumber.replace(/^(DZ|DF|KRN|FOD|MED|SRV|MKT)-/, '')}`
          : trackingDrafts[order.orderId];
      await advanceOrderStatusBySeller(order, nextStatus, defaultTracking);

      if (nextStatus === 'packed') {
        try {
          const disp = await dispatchPackedOrderToDelivery({
            sourceType: 'marketplace',
            orderId: order.orderId,
            orderNumber: order.orderNumber,
            sellerId: order.sellerId,
            storeName: order.storeName || sellerStore.storeName,
            pickupCity: sellerStore.city,
            buyerId: order.buyerId,
            buyerName: order.buyerName,
            buyerPhone: order.buyerPhone,
            shippingAddress: order.shippingAddress,
            shippingCity: order.shippingCity,
            shippingPostalCode: order.shippingPostalCode,
            productId: order.productId,
            productTitle: order.productTitle,
            productImage: order.productImage,
            itemSummary: `${order.productTitle} (${order.size} × ${order.quantity})`,
            paymentMethod: order.paymentMethod,
            totalAmount: order.totalAmount,
            trackingCode: defaultTracking,
          });
          setSellerDispatches((prev) => [
            disp,
            ...prev.filter((d) => d.dispatchId !== disp.dispatchId),
          ]);
          onNotify(
            `Order ${order.orderNumber} packed & automatically routed to the Delivery Boy queue.`
          );
        } catch {
          onNotify(`Order ${order.orderNumber} packed & routed to Delivery Boy.`);
        }
      } else {
        onNotify(`Order ${order.orderNumber} updated to ${nextStatus}.`);
      }
      if (nextStatus === 'packed') {
        void loadSellerOps();
      }
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCloseReturnedCancelledOrder = async (order: Order) => {
    setUpdatingOrderId(order.orderId);
    try {
      await closeReturnedCancelledOrderBySeller(order.orderId);
      onNotify(
        `Returned parcel verified & order ${order.orderNumber} closed. Inventory stock restored.`
      );
      void loadSellerOps();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to close returned order.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleConfirmSellerCancel = async (reasonCategory: string, reasonDetail: string) => {
    if (!cancelTarget) return;
    setCancellingOrder(true);
    try {
      const rec = await recordOrderCancellation({
        orderId: cancelTarget.orderId,
        orderNumber: cancelTarget.orderNumber,
        productId: cancelTarget.productId,
        productTitle: cancelTarget.productTitle,
        sellerId: cancelTarget.sellerId,
        storeName: cancelTarget.storeName || sellerStore.storeName,
        buyerId: cancelTarget.buyerId,
        buyerName: cancelTarget.buyerName,
        cancelledBy: 'seller',
        reasonCategory,
        reasonDetail,
      });
      setSellerCancellations((prev) => [rec, ...prev.filter((c) => c.orderId !== rec.orderId)]);
      await advanceOrderStatusBySeller(cancelTarget, 'cancelled');
      onNotify(
        `Order ${cancelTarget.orderNumber} cancelled. Reason recorded for buyer visibility & review auto-reply.`
      );
      setCancelTarget(null);
      void loadSellerOps();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBank(true);
    try {
      await saveSellerPayoutAccount({
        sellerId: firebaseUser.uid,
        beneficiaryName,
        bankName,
        accountLast4,
        ifscCode,
        upiId,
        gstNumber,
        settlementCycle,
        isNew: !payoutAccount,
      });
      onNotify('Settlement bank & GST profile saved securely.');
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setSavingBank(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(withdrawAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onNotify('Enter a valid withdrawal amount.');
      return;
    }
    if (numericAmount > analytics.availableBalance) {
      onNotify(`Withdrawal cannot exceed available balance (${formatINR(analytics.availableBalance)}).`);
      return;
    }
    setRequestingPayout(true);
    try {
      const ref = await requestSellerPayout(
        firebaseUser.uid,
        numericAmount,
        withdrawMethod,
        payoutAccount,
        withdrawNote
      );
      setWithdrawAmount('');
      setWithdrawNote('');
      onNotify(`Payout ${ref} requested for ${formatINR(numericAmount)}.`);
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setRequestingPayout(false);
    }
  };

  const handleExportSalesCsv = () => {
    if (effectiveOrders.length === 0) return;
    downloadCsv(
      `d-zone-sales-${sellerStore.storeName.toLowerCase().replace(/\s+/g, '-')}.csv`,
      effectiveOrders.map((o) => ({
        OrderNumber: o.orderNumber,
        Date: formatTimestamp(o.createdAt),
        Product: o.productTitle,
        Option: o.size,
        Quantity: o.quantity,
        Buyer: o.buyerName,
        City: o.shippingCity,
        PaymentMethod: o.paymentMethod,
        Status: o.status,
        GrossINR: o.totalAmount,
        CommissionINR: o.platformFee,
        NetSellerINR: o.sellerNetAmount,
      }))
    );
  };

  const handleSaveSellerUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUserProfile(true);
    try {
      await saveUserProfile({
        uid: firebaseUser.uid,
        displayName: profileDisplayName.trim(),
        email:
          firebaseUser.email ||
          userProfile?.email ||
          `member-${firebaseUser.uid.slice(0, 8)}@dzone.in`,
        phone: profilePhone.trim(),
        addressLine: profileAddressLine.trim(),
        city: profileCity.trim(),
        postalCode: profilePostalCode.replace(/\s+/g, '').trim(),
        accountMode: 'seller',
        isNew: !userProfile,
      });
      onNotify('User profile & personal address updated.');
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setSavingUserProfile(false);
    }
  };

  const handleDetectProfileGps = async () => {
    setLocatingProfileGps(true);
    try {
      const loc = await detectBrowserGps();
      if (loc.city) setProfileCity(loc.city);
      if (loc.postalCode) setProfilePostalCode(loc.postalCode);
      if (loc.areaName && !profileAddressLine.trim()) setProfileAddressLine(loc.areaName);
      onNotify(
        `Detected location: ${[loc.city, loc.postalCode].filter(Boolean).join(' · ') || 'GPS pinned'}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to detect GPS location.');
    } finally {
      setLocatingProfileGps(false);
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    try {
      const cleanPin = storePostalCode.replace(/\s+/g, '').trim();
      await saveSellerStore({
        sellerId: firebaseUser.uid,
        storeName,
        tagline,
        categoryFocus,
        registeredCategories,
        addressLine: storeAddressLine.trim(),
        city: storeCity,
        postalCode: cleanPin,
        gstVerified: gstNumber.trim().length >= 10 || sellerStore.gstVerified,
        isNew: false,
      });
      if (cleanPin) {
        setSellerLocationPostalCode(cleanPin);
      }
      onNotify('Storefront profile & default stock pincode updated.');
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setSavingStore(false);
    }
  };

  const hasValidSellerKyc = isSellerApproved;

  const pendingDispatchesCount = sellerDispatches.filter(
    (d) => d.stage !== 'delivered'
  ).length;

  const navTabs: { id: SellerTab; label: string; icon: typeof BarChart3; count?: number }[] = [
    { id: 'overview', label: 'Sales Overview', icon: BarChart3 },
    { id: 'nearby', label: 'Nearby Order Alerts', icon: BellRing },
    { id: 'orders', label: 'Orders & Dispatch', icon: Truck, count: analytics.activeOrdersCount },
    { id: 'delivery', label: 'Delivery Boy Page', icon: Bike, count: pendingDispatchesCount },
    {
      id: 'returns',
      label: 'Refunds & Replacements',
      icon: RotateCcw,
      count: pendingReturnsCount,
    },
    { id: 'reviews', label: 'Reviews & Score', icon: Award, count: sellerReviews.length },
    { id: 'catalog', label: 'Catalog & Stock', icon: Package, count: sellerProducts.length },
    { id: 'accounts', label: 'Accounts & Payouts', icon: Wallet },
    { id: 'settings', label: 'Profile & Store', icon: Settings },
  ];

  const tabTitles: Record<SellerTab, string> = {
    overview: 'Sales Overview',
    nearby: 'Nearby Order Alerts & Store Location',
    orders: 'Orders & Dispatch',
    delivery: 'Delivery Boy Dispatch Page',
    returns: 'Refunds & Replacements',
    reviews: 'Customer Reviews & Seller Score',
    catalog: 'Catalog & Stock',
    accounts: 'Accounts & Payouts',
    settings: 'User Profile, Store Address & Gov Proof',
  };

  return (
    <div className="bg-[#FAF9F7] min-h-screen">
      {/* Row 1: Dark Crimson Folder-Tab Bar (matches Marketplace) */}
      <div className="pt-2.5 sm:pt-3" style={{ backgroundColor: '#241016' }}>
        <div
          role="tablist"
          aria-label="Seller workspace shortcuts"
          className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 flex items-end gap-2 sm:gap-3 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'overview' as const, label: 'Sale Products Hub', icon: Store },
            { id: 'orders' as const, label: 'Orders', icon: Truck, count: analytics.activeOrdersCount },
            { id: 'catalog' as const, label: 'Catalog', icon: Package, count: sellerProducts.length },
            { id: 'nearby' as const, label: 'Alerts', icon: BellRing },
          ].map((folder) => {
            const Icon = folder.icon;
            const isFolderActive =
              folder.id === 'overview'
                ? activeTab !== 'orders' && activeTab !== 'catalog' && activeTab !== 'nearby'
                : activeTab === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                role="tab"
                aria-selected={isFolderActive}
                onClick={() => setActiveTab(folder.id)}
                style={
                  isFolderActive ? { backgroundColor: '#F6D8E0', color: '#9E1B32' } : undefined
                }
                className={`relative shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-tight transition-all cursor-pointer ${
                  isFolderActive
                    ? 'h-[48px] px-4 sm:px-6 rounded-t-2xl text-sm sm:text-base shadow-none'
                    : 'h-[40px] mb-1.5 px-3.5 sm:px-5 rounded-xl bg-white/92 hover:bg-white text-[#171514] text-xs sm:text-sm shadow-xs'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{folder.label}</span>
                {typeof folder.count === 'number' && folder.count > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                      isFolderActive
                        ? 'bg-white/85 text-[#9E1B32]'
                        : 'bg-[#171514]/10 text-[#171514]'
                    }`}
                  >
                    {folder.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="hidden md:flex ml-auto mb-2.5 items-center gap-2 text-[11px] font-medium text-white/80 shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#E8D5B0]" />
            <span>
              {sellerStore.city}
              {sellerStore.postalCode ? ` · PIN ${sellerStore.postalCode}` : ''} ·{' '}
              {registeredCategories.length}{' '}
              {registeredCategories.length === 1 ? 'Category' : 'Categories'}
            </span>
          </div>
        </div>
      </div>

      {/* Seamless Crimson-Blush Gradient Canvas */}
      <div
        style={{
          background:
            'linear-gradient(180deg, #F6D8E0 0%, #F9E7EC 40%, #FBF1E8 78%, #FAF9F7 100%)',
        }}
        className="pb-5 sm:pb-6"
      >
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-3.5 sm:pt-4 space-y-3.5 sm:space-y-4">
          {/* Row 2: Store Header + Floating Balance & Switch Role Bubbles */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9E1B32] leading-tight">
                D-Zone Sale Products
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#171514] truncate tracking-[-0.015em] mt-0.5">
                {sellerStore.storeName}
              </h1>
              <span className="block text-[11px] sm:text-xs text-[#4A453F]/90 truncate mt-0.5">
                {tabTitles[activeTab]} · {sellerStore.city}
                {sellerStore.postalCode ? ` (${sellerStore.postalCode})` : ''}
                {sellerScore && sellerScore.totalReviews > 0
                  ? ` · ★ ${sellerScore.averageRating} (${sellerScore.sellerScore}/100)`
                  : ''}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('accounts')}
                title={`Available Payout Balance: ${formatINR(analytics.availableBalance)}`}
                className="relative w-11 h-11 rounded-full bg-white shadow-md hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
              >
                <Wallet className="w-5 h-5 text-[#9E1B32]" />
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[9px] font-mono font-bold tabular-nums shadow-xs border bg-[#FFFBEB] border-[#FCD34D] text-[#92400E] whitespace-nowrap">
                  {formatINR(analytics.availableBalance)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Edit User Profile & Store Address"
                aria-label="Edit profile and store settings"
                className="w-11 h-11 rounded-full bg-white/95 hover:bg-white shadow-md hover:scale-105 active:scale-95 transition-transform flex items-center justify-center text-[#9E1B32] border border-white cursor-pointer"
              >
                <UserIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Row 3: Icon-Above-Label Horizontal Workspace Tabs (with active underline bar) */}
          <div className="flex items-stretch gap-1 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5 -mx-1 px-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={`top-tab-${tab.id}`}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="relative flex flex-col items-center justify-start gap-1 min-w-[74px] sm:min-w-[88px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                >
                  <Icon
                    className={`w-5 h-5 transition-colors ${
                      isActive ? 'text-[#9E1B32] stroke-[2.3]' : 'text-[#3F3A35] stroke-[1.7]'
                    }`}
                  />
                  <span
                    className={`text-[11px] whitespace-nowrap leading-tight ${
                      isActive ? 'font-bold text-[#9E1B32]' : 'font-medium text-[#3F3A35]'
                    }`}
                  >
                    {tab.label.split(' ')[0]}
                    {typeof tab.count === 'number' && tab.count > 0 ? ` (${tab.count})` : ''}
                  </span>
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#9E1B32]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Row 4: Two-Card Marketplace-Style Bento Strip */}
          <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-4 py-3 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border-2 border-dashed border-white/60 bg-[#9E1B32] text-white shadow-xs">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-90">
                  Net
                </span>
                <span className="h-4 w-px bg-white/40" />
                <span className="font-mono text-sm sm:text-base font-extrabold tabular-nums">
                  {formatINR(analytics.totalNetEarnings)}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-extrabold text-[#171514]">
                Gross Sales {formatINR(analytics.grossSales)} · {analytics.unitsSold} units
              </p>
            </button>

            <span
              aria-hidden="true"
              className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-[#9E1B32] text-white items-center justify-center shadow-md ring-2 ring-white"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-4 py-3 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF1F2] border border-[#FECDD3] text-[#9E1B32] tabular-nums">
                  {analytics.activeOrdersCount} Active Orders
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] tabular-nums">
                  {analytics.deliveredOrdersCount} Delivered
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] tabular-nums">
                  {sellerProducts.length} Listings
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#6A625A]">
                Tap to dispatch orders or manage live product stock
              </p>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[248px_1fr] gap-5 sm:gap-6 items-start">
        {/* Left Sidebar Navigation (Desktop) / Hidden duplicate strip on mobile */}
        <aside className="hidden lg:block bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 lg:sticky lg:top-22">
          <div className="pb-3 sm:pb-4 mb-3 sm:mb-4 border-b border-[#EFECE6] flex items-center justify-between lg:block gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9E1B32]">
                D-Zone Seller Hub
              </p>
              <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#171514] truncate mt-0.5">
                {sellerStore.storeName}
              </h2>
              <p className="text-xs text-[#6A625A] truncate">
                {sellerStore.city} · {registeredCategories.length}{' '}
                {registeredCategories.length === 1 ? 'Category' : 'Categories'}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {registeredCategories.slice(0, 3).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveTab('catalog');
                      setSelectedStockCategory(cat);
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#FAF9F7] border border-[#E5DFD6] text-[#4A453F] hover:border-[#9E1B32] hover:text-[#9E1B32] truncate max-w-[140px] cursor-pointer"
                  >
                    {cat}
                  </button>
                ))}
                {registeredCategories.length > 3 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono text-[#6A625A] bg-[#F3EFEA]">
                    +{registeredCategories.length - 3} more
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterCategoryModal(true)}
                className="mt-2.5 w-full min-h-[34px] px-2.5 py-1.5 rounded-xl border border-dashed border-[#9E1B32]/50 bg-[#FFF8F9] hover:bg-[#9E1B32] hover:text-white text-[#9E1B32] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Register Another Category</span>
              </button>
              {sellerScore && sellerScore.totalReviews > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="mt-2 text-[11px] font-mono tabular-nums text-[#171514] hover:text-[#9E1B32] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3 h-3 text-[#D97706] fill-current" />
                  <span>
                    Score {sellerScore.sellerScore}/100 · {sellerScore.tier}
                  </span>
                </button>
              )}
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto no-scrollbar lg:overflow-visible">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative min-h-[42px] flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[#4A453F] hover:bg-[#FFF1F2] hover:text-[#9E1B32]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="seller-tab-gloss"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#9E1B32]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span
                      className={`relative z-10 text-[11px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#F5F2EC] text-[#6A625A]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </nav>

          {/* Workspace Switching & Sign Out */}
          <div className="pt-3 mt-3 border-t border-[#EFECE6] flex flex-wrap lg:flex-col gap-1.5">
            <button
              type="button"
              onClick={onOpenRolePicker}
              className="min-h-[38px] flex-1 lg:flex-initial inline-flex items-center justify-center lg:justify-start gap-2 px-3 rounded-xl text-xs font-medium text-[#171514] hover:text-[#9E1B32] hover:bg-[#FFF1F2] border border-[#DCD5CA] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>Switch Role</span>
            </button>
            <button
              type="button"
              disabled={switchingAccount}
              onClick={async () => {
                setSwitchingAccount(true);
                try {
                  await onSwitchAccount();
                } finally {
                  setSwitchingAccount(false);
                }
              }}
              className="min-h-[38px] flex-1 lg:flex-initial inline-flex items-center justify-center lg:justify-start gap-2 px-3 rounded-xl text-xs font-medium text-[#4A453F] hover:text-[#171514] hover:bg-[#F3EFEA] border border-[#E7E3DC] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>{switchingAccount ? 'Switching...' : 'Switch Account'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-[38px] inline-flex items-center justify-center lg:justify-start gap-2 px-3 rounded-xl text-xs font-medium text-[#6A625A] hover:text-[#9E1B32] hover:bg-[#FAF9F7] transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <section className="min-w-0 space-y-5 sm:space-y-6">
          {/* Breadcrumb & Primary Action Header */}
          <div className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
            <div>
              <p className="text-xs text-[#6A625A]">
                D-Zone Seller Hub /{' '}
                <span className="text-[#9E1B32] font-semibold">{tabTitles[activeTab]}</span>
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#171514] mt-0.5">
                {tabTitles[activeTab]}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'overview' && sellerOrders.length > 0 && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleExportSalesCsv}
                  className="gloss-btn min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-[#DCD5CA] text-[#171514] hover:bg-[#F3EFEA] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Sales CSV</span>
                </motion.button>
              )}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowRegisterCategoryModal(true)}
                className="gloss-btn min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-[#171514] bg-white hover:bg-[#171514] hover:text-white text-[#171514] whitespace-nowrap cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>+ Category</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowAgentModal(true)}
                className="gloss-btn min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#171514] hover:bg-[#2F2A27] text-white whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#F4B8C2]" />
                <span>Add with Agent</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setActiveTab('catalog');
                  handleOpenCreateProduct();
                }}
                className="gloss-btn min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#9E1B32] hover:bg-[#7D1427] text-white whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add Product</span>
              </motion.button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {/* ================= TAB 1: OVERVIEW & ANALYTICS ================= */}
            {activeTab === 'overview' && (
              <GlossyViewTransition key="seller-overview" className="space-y-5 sm:space-y-6">
                {/* 4-Column KPI Grid */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                  <GlossySurface lift className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 sm:p-5">
                    <p className="text-[11px] font-medium text-[#6A625A] mb-1">Gross Merchandise Sales</p>
                    <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#171514]">
                      {formatINR(analytics.grossSales)}
                    </p>
                    <p className="text-[11px] text-[#6A625A] mt-1 tabular-nums">
                      {analytics.unitsSold} units sold
                    </p>
                  </GlossySurface>

                  <GlossySurface lift className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 sm:p-5">
                    <p className="text-[11px] font-medium text-[#6A625A] mb-1">Net Seller Earnings</p>
                    <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#047857]">
                      {formatINR(analytics.totalNetEarnings)}
                    </p>
                    <p className="text-[11px] text-[#6A625A] mt-1 tabular-nums">
                      After 8% fee ({formatINR(analytics.totalCommission)})
                    </p>
                  </GlossySurface>

                  <GlossySurface lift className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 sm:p-5">
                    <p className="text-[11px] font-medium text-[#6A625A] mb-1">Seller Reputation Score</p>
                    <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#171514]">
                      {sellerScore && sellerScore.totalReviews > 0
                        ? `${sellerScore.sellerScore}/100`
                        : 'New'}
                    </p>
                    <p className="text-[11px] text-[#6A625A] mt-1 tabular-nums">
                      {sellerScore && sellerScore.totalReviews > 0
                        ? `${sellerScore.averageRating}★ avg · ${sellerScore.totalReviews} reviews`
                        : 'Auto-scored from customer reviews'}
                    </p>
                  </GlossySurface>

                  <GlossySurface lift className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 sm:p-5">
                    <p className="text-[11px] font-medium text-[#6A625A] mb-1">Fulfillment &amp; Returns</p>
                    <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#9E1B32]">
                      {analytics.activeOrdersCount}
                    </p>
                    <p className="text-[11px] text-[#6A625A] mt-1 tabular-nums">
                      {analytics.deliveredOrdersCount} delivered · {pendingReturnsCount} returns open
                    </p>
                  </GlossySurface>
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
                  <div className="bg-white rounded-2xl shadow-xs border border-[#EFE6DA] p-4 sm:p-6">
                    <div className="mb-4 sm:mb-5">
                      <h3 className="text-base font-semibold text-[#171514]">
                        Daily Revenue &amp; Net Settlement
                      </h3>
                      <p className="text-xs text-[#6A625A]">
                        Live gross sales vs net payout by order date
                      </p>
                    </div>
                    {analytics.dailySeries.length === 0 ? (
                      <div className="h-56 sm:h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#E2DCD2] px-5">
                        <p className="text-sm font-medium text-[#171514] mb-1">
                          Waiting for your first live order
                        </p>
                        <p className="text-xs text-[#6A625A]">
                          Place an order from the storefront to watch your revenue curve update in
                          real time.
                        </p>
                      </div>
                    ) : (
                      <div className="h-60 sm:h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={analytics.dailySeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                            <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6A625A' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#6A625A' }} width={52} />
                            <Tooltip
                              formatter={(val: unknown) => formatINR(Number(val) || 0)}
                              contentStyle={{
                                backgroundColor: '#FFFFFF',
                                border: '1px solid #E7E3DC',
                                fontSize: '12px',
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="gross"
                              name="Gross Sales"
                              stroke="#9E1B32"
                              fill="#9E1B32"
                              fillOpacity={0.14}
                              strokeWidth={2}
                            />
                            <Area
                              type="monotone"
                              dataKey="net"
                              name="Net Earnings"
                              stroke="#171514"
                              fill="#171514"
                              fillOpacity={0.08}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E7E3DC] p-4 sm:p-6">
                    <div className="mb-4 sm:mb-5">
                      <h3 className="text-base font-semibold text-[#171514]">
                        Top Performing Products
                      </h3>
                      <p className="text-xs text-[#6A625A]">Gross revenue contribution by SKU</p>
                    </div>
                    {analytics.topProductsChart.length === 0 ? (
                      <div className="h-56 sm:h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#E2DCD2] px-5">
                        <p className="text-sm font-medium text-[#171514] mb-1">No SKU sales yet</p>
                        <p className="text-xs text-[#6A625A]">
                          Best-selling items across your departments will appear here once purchased.
                        </p>
                      </div>
                    ) : (
                      <div className="h-60 sm:h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analytics.topProductsChart} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                            <XAxis type="number" tick={{ fontSize: 11, fill: '#6A625A' }} />
                            <YAxis
                              type="category"
                              dataKey="name"
                              width={110}
                              tick={{ fontSize: 11, fill: '#4A453F' }}
                            />
                            <Tooltip
                              formatter={(val: unknown) => formatINR(Number(val) || 0)}
                              contentStyle={{
                                backgroundColor: '#FFFFFF',
                                border: '1px solid #E7E3DC',
                                fontSize: '12px',
                              }}
                            />
                            <Bar
                              dataKey="revenue"
                              name="Gross Sales"
                              fill="#9E1B32"
                              radius={[0, 2, 2, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent Live Orders — Responsive Mobile Cards + Tablet/Desktop Table */}
                <div className="bg-white border border-[#E7E3DC]">
                  <div className="px-4 sm:px-6 py-4 border-b border-[#EFECE6] flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#171514]">Recent Live Orders</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="min-h-[36px] text-xs font-semibold text-[#9E1B32] hover:underline cursor-pointer"
                    >
                      Manage All Orders
                    </button>
                  </div>
                  {effectiveOrders.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#6A625A]">
                      No incoming orders yet. Ensure your products are active in Catalog &amp; Stock.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Card List */}
                      <div className="md:hidden divide-y divide-[#F4F0EA]">
                        {effectiveOrders.slice(0, 6).map((ord) => (
                          <div key={ord.orderId} className="p-4 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-[#171514]">
                                {ord.orderNumber}
                              </span>
                              <AnimatedStatusBadge
                                status={ord.status}
                                label={ord.status}
                                iconMode={ord.status === 'shipped' ? 'truck' : 'package'}
                                className="text-xs capitalize"
                              />
                            </div>
                            <p className="text-sm font-medium text-[#171514] truncate">
                              {ord.productTitle} ({ord.size} × {ord.quantity})
                            </p>
                            <div className="flex items-center justify-between text-xs text-[#6A625A]">
                              <span className="truncate">
                                {ord.buyerName} · {ord.shippingCity}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-[#16A34A] shrink-0">
                                {formatINR(ord.sellerNetAmount)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Tablet & Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-[#EFECE6] text-xs text-[#6A625A]">
                              <th className="py-3 px-5 font-medium">Order</th>
                              <th className="py-3 px-4 font-medium">Product</th>
                              <th className="py-3 px-4 font-medium">Buyer</th>
                              <th className="py-3 px-4 font-medium">Status</th>
                              <th className="py-3 px-5 font-medium text-right">Net Payout</th>
                            </tr>
                          </thead>
                          <tbody>
                            {effectiveOrders.slice(0, 6).map((ord) => (
                              <tr
                                key={ord.orderId}
                                className="border-b border-[#F4F0EA] last:border-b-0 hover:bg-[#FAF9F7] transition-colors"
                              >
                                <td className="py-3 px-5 font-mono text-xs font-medium text-[#171514]">
                                  {ord.orderNumber}
                                </td>
                                <td className="py-3 px-4 text-[#171514] max-w-[220px] truncate">
                                  {ord.productTitle} ({ord.size} × {ord.quantity})
                                </td>
                                <td className="py-3 px-4 text-[#57524C]">
                                  {ord.buyerName} · {ord.shippingCity}
                                </td>
                                <td className="py-3 px-4 capitalize font-medium text-[#171514]">
                                  <AnimatedStatusBadge
                                    status={ord.status}
                                    label={ord.status}
                                    iconMode={ord.status === 'shipped' ? 'truck' : 'package'}
                                    className="text-xs capitalize"
                                  />
                                </td>
                                <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-[#16A34A]">
                                  {formatINR(ord.sellerNetAmount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </GlossyViewTransition>
            )}

            {/* ================= TAB 2: ORDERS & DISPATCH ================= */}
            {activeTab === 'orders' && (
              <GlossyViewTransition key="seller-orders" className="space-y-5">
                <div className="bg-white border border-[#E7E3DC] p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      ['all', 'placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as const
                    ).map((st) => {
                      const active = orderStatusFilter === st;
                      return (
                        <motion.button
                          key={st}
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => setOrderStatusFilter(st)}
                          className={`relative min-h-[40px] px-3.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'text-white'
                              : 'bg-[#F2EFE9] text-[#57524C] hover:text-[#171514]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="seller-order-filter-gloss"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 bg-[#171514]"
                            />
                          )}
                          <span className="relative z-10">{st}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, buyer, city..."
                    className="w-full md:w-64 min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                  />
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="bg-white border border-[#E7E3DC] py-14 px-6 text-center text-sm text-[#6A625A]">
                    No orders found for this filter.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredOrders.map((ord) => {
                      const transition = NEXT_ORDER_TRANSITION[ord.status];
                      const dispatch = dispatchByOrderId.get(ord.orderId);
                      const cancelRec = cancellationByOrderId.get(ord.orderId);
                      return (
                        <GlossySurface
                          key={ord.orderId}
                          className="bg-white border border-[#E7E3DC] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5"
                        >
                          <div className="flex gap-3.5 sm:gap-4 min-w-0">
                            <div className="w-16 h-22 bg-[#F4F0EA] shrink-0 overflow-hidden">
                              <SmartImage
                                src={ord.productImage}
                                alt={ord.productTitle}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6A625A]">
                                <span className="font-mono font-semibold text-[#171514]">
                                  {ord.orderNumber}
                                </span>
                                <span>·</span>
                                <span>{formatTimestamp(ord.createdAt)}</span>
                                <span>·</span>
                                <span className="uppercase font-medium text-[#171514]">
                                  {ord.paymentMethod}
                                </span>
                              </div>
                              <h4 className="text-sm sm:text-base font-semibold text-[#171514] mt-1">
                                {ord.productTitle}
                              </h4>
                              <p className="text-xs text-[#57524C] mt-0.5">
                                Option {ord.size} · Qty {ord.quantity} · Gross{' '}
                                <span className="font-mono tabular-nums">
                                  {formatINR(ord.totalAmount)}
                                </span>{' '}
                                · Your Net{' '}
                                <span className="font-mono tabular-nums font-semibold text-[#16A34A]">
                                  {formatINR(ord.sellerNetAmount)}
                                </span>
                              </p>
                              <p className="text-xs text-[#6A625A] mt-1 leading-relaxed">
                                Ship to: {ord.buyerName} ({ord.buyerPhone}) — {ord.shippingAddress},{' '}
                                {ord.shippingCity} {ord.shippingPostalCode}
                              </p>
                              {dispatch && (
                                <AnimatedRiderBanner
                                  stage={dispatch.stage}
                                  riderName={
                                    dispatch.courierPartner
                                      ? `${dispatch.courierPartner} (${dispatch.courierTrackingId || dispatch.trackingCode})`
                                      : dispatch.deliveryBoyName
                                  }
                                  note={dispatch.deliveryNote}
                                  stageText={
                                    dispatch.stage === 'ready_for_pickup'
                                      ? dispatch.deliveryMode === 'intercity_hub'
                                        ? `Queued for Rider → Courier Hub (${dispatch.pickupCity} → ${dispatch.shippingCity})`
                                        : 'Queued for Rider Pickup'
                                      : dispatch.stage === 'picked'
                                        ? dispatch.deliveryMode === 'intercity_hub'
                                          ? 'Picked from Seller · Dropping at Origin Courier Hub'
                                          : 'Picked from Seller'
                                        : dispatch.stage === 'handed_to_hub'
                                          ? `Handed to ${dispatch.courierPartner || 'Courier'} Hub (AWB: ${dispatch.courierTrackingId})`
                                          : dispatch.stage === 'in_transit_hub'
                                            ? `Intercity Hub Transit via ${dispatch.courierPartner || 'Courier'}`
                                            : dispatch.stage === 'at_dest_hub'
                                              ? `Arrived at ${dispatch.shippingCity} Destination Hub`
                                              : dispatch.stage === 'hub_out_for_delivery'
                                                ? `${dispatch.courierPartner || 'Hub'} Out for Delivery (${dispatch.shippingCity})`
                                                : dispatch.stage === 'taken'
                                                  ? 'Taken (Out for Delivery)'
                                                  : dispatch.stage === 'returning_to_seller'
                                                    ? 'Cancelled — Parcel returning back to you'
                                                    : dispatch.stage === 'returned_to_seller'
                                                      ? 'Returned to your store — confirm receipt to close'
                                                      : dispatch.stage === 'closed_cancelled'
                                                        ? 'Cancelled & Closed by Seller'
                                                        : dispatch.courierPartner
                                                          ? `Delivered to Buyer by ${dispatch.courierPartner} Hub`
                                                          : 'Delivered to Buyer by Delivery Boy'
                                  }
                                />
                              )}
                              {ord.status === 'cancelled' && cancelRec && (
                                <p className="text-xs text-[#DC2626] mt-1.5">
                                  Cancelled by{' '}
                                  <strong>{cancelRec.cancelledBy === 'seller' ? 'Seller' : 'Buyer'}</strong>:{' '}
                                  {cancelRec.reasonCategory} — {cancelRec.reasonDetail}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#F4F0EA]">
                            <AnimatedStatusBadge
                              status={ord.status}
                              label={ord.status}
                              iconMode={ord.status === 'shipped' ? 'truck' : 'package'}
                              bordered
                              className="capitalize py-1.5"
                            />

                            {ord.status === 'packed' && (
                              <input
                                type="text"
                                maxLength={40}
                                value={trackingDrafts[ord.orderId] ?? ord.trackingCode}
                                onChange={(e) =>
                                  setTrackingDrafts((prev) => ({
                                    ...prev,
                                    [ord.orderId]: e.target.value,
                                  }))
                                }
                                placeholder="AWB Tracking ID"
                                className="min-h-[44px] px-3 py-1.5 text-xs font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none w-full sm:w-40"
                              />
                            )}

                            {transition && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                disabled={updatingOrderId === ord.orderId}
                                onClick={() => void handleAdvanceOrder(ord, transition.next)}
                                className="gloss-btn min-h-[44px] flex-1 sm:flex-initial px-4 py-2 text-xs font-medium bg-[#171514] hover:bg-[#9E1B32] text-white whitespace-nowrap disabled:opacity-60 cursor-pointer"
                              >
                                {updatingOrderId === ord.orderId
                                  ? 'Updating...'
                                  : transition.next === 'packed'
                                    ? 'Mark Packed → Delivery Boy'
                                    : transition.label}
                              </motion.button>
                            )}

                            {(ord.status === 'packed' || ord.status === 'shipped') && (
                              <>
                                <span className="px-3 py-2 text-[11px] font-medium bg-[#FAF6F0] border border-[#E2DCD2] text-[#4A453F]">
                                  With Delivery Boy · Only Delivery Boy closes Delivered
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('delivery')}
                                  className="min-h-[44px] px-3.5 py-2 text-xs font-medium border border-[#DCD5CA] bg-[#FAF9F7] hover:border-[#171514] text-[#171514] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                >
                                  <Bike className="w-3.5 h-3.5 text-[#9E1B32]" />
                                  <span>Delivery Boy Queue</span>
                                </button>
                              </>
                            )}

                            {ord.status === 'returning_to_seller' && (
                              <span className="px-3 py-2 text-xs font-medium bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                                Cancelled · Delivery Boy bringing parcel back to you
                              </span>
                            )}

                            {ord.status === 'returned_to_seller' && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                disabled={updatingOrderId === ord.orderId}
                                onClick={() => void handleCloseReturnedCancelledOrder(ord)}
                                className="gloss-btn min-h-[44px] px-4 py-2 text-xs font-medium bg-[#16A34A] hover:bg-[#15803D] text-white whitespace-nowrap disabled:opacity-60 cursor-pointer"
                              >
                                {updatingOrderId === ord.orderId
                                  ? 'Closing...'
                                  : 'Confirm Parcel Received & Close'}
                              </motion.button>
                            )}

                            {(ord.status === 'placed' || ord.status === 'confirmed') && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                disabled={updatingOrderId === ord.orderId}
                                onClick={() => setCancelTarget(ord)}
                                className="min-h-[44px] px-3.5 py-2 text-xs font-medium border border-[#DCD5CA] text-[#DC2626] hover:bg-[#DC2626]/5 transition-colors cursor-pointer"
                              >
                                Cancel
                              </motion.button>
                            )}
                          </div>
                        </GlossySurface>
                      );
                    })}
                  </div>
                )}
              </GlossyViewTransition>
            )}

            {/* ================= TAB 2A-DELIVERY: DELIVERY BOY PAGE ================= */}
            {activeTab === 'delivery' && (
              <GlossyViewTransition key="seller-delivery">
                <EmployeeDeliveryDesk
                  dispatches={sellerDispatches}
                  marketplaceOrders={sellerOrders}
                  loading={loadingSellerOps}
                  onRefresh={loadSellerOps}
                  onDispatchUpdated={(updated) => {
                    setSellerDispatches((prev) =>
                      prev.map((d) => (d.dispatchId === updated.dispatchId ? updated : d))
                    );
                    void loadSellerOps();
                  }}
                  onNotify={onNotify}
                  portalLabel="Seller Delivery Boy Monitor"
                  title="Packed Parcels & Returned-to-Seller Queue"
                  mode="seller_monitor"
                />
              </GlossyViewTransition>
            )}

            {/* ================= TAB 2B: REFUNDS & REPLACEMENTS ================= */}
            {activeTab === 'returns' && (
              <GlossyViewTransition key="seller-returns">
                <SellerReturnsTab
                  requests={sellerReturns}
                  loading={loadingSellerOps}
                  onRefresh={loadSellerOps}
                  onUpdated={(updated) => {
                    setSellerReturns((prev) =>
                      prev.map((r) => (r.requestId === updated.requestId ? updated : r))
                    );
                    void loadSellerOps();
                  }}
                  onNotify={onNotify}
                />
              </GlossyViewTransition>
            )}

            {/* ================= TAB 2C: CUSTOMER REVIEWS & SELLER SCORE ================= */}
            {activeTab === 'reviews' && (
              <GlossyViewTransition key="seller-reviews">
                <SellerReviewsScoreTab
                  storeName={sellerStore.storeName}
                  sellerScore={sellerScore}
                  reviews={sellerReviews}
                  loading={loadingSellerOps}
                  onRefresh={loadSellerOps}
                  onReviewUpdated={(updated) => {
                    setSellerReviews((prev) =>
                      prev.map((r) => (r.reviewId === updated.reviewId ? updated : r))
                    );
                  }}
                  onNotify={onNotify}
                />
              </GlossyViewTransition>
            )}

            {/* ================= TAB 3: CATALOG & INVENTORY ================= */}
            {activeTab === 'catalog' && (
              <GlossyViewTransition key="seller-catalog" className="space-y-6">
                {/* Create / Edit Product Form */}
                <AnimatePresence>
                  {showProductForm && (
                    <motion.form
                      initial={{ opacity: 0, y: -12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      onSubmit={handleSaveProduct}
                      className="bg-white border border-[#171514] p-4 sm:p-6 space-y-5 shadow-md"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE6]">
                        <h3 className="font-editorial text-2xl font-semibold text-[#171514]">
                          {editingProductId ? 'Edit Product Listing' : 'Publish New Product'}
                        </h3>
                        <div className="flex items-center gap-2">
                          {!editingProductId && (
                            <button
                              type="button"
                              onClick={() => setShowAgentModal(true)}
                              className="min-h-[38px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#F4B8C2]" />
                              <span>Fill with Agent</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowProductForm(false)}
                            className="min-h-[40px] px-3 text-xs font-medium text-[#6A625A] hover:text-[#171514] cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>

                      {!editingProductId && (
                        <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#171514]">
                            <Globe className="w-3.5 h-3.5 text-[#9E1B32]" />
                            <span>Quick Autofill from Product / Instagram URL</span>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={urlImportInput}
                              onChange={(e) => setUrlImportInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleAutofillFromUrl();
                                }
                              }}
                              placeholder="Paste product or Instagram URL — fetches title, price, photos & trains DORA"
                              className="flex-1 min-h-[40px] px-3 bg-white border border-[#DCD5CA] text-xs sm:text-sm focus:border-[#171514] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={fetchingUrlImport || !urlImportInput.trim()}
                              onClick={() => void handleAutofillFromUrl()}
                              className="gloss-btn min-h-[40px] px-4 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              {fetchingUrlImport ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Fetching Details &amp; Photos...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Autofill &amp; Fetch Photos</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {(() => {
                        const pools = buildProductSuggestionPools(
                          sellerProducts,
                          onlineCatalogItems,
                          productForm.category
                        );
                        const handlePickCategory = (nextCat: ProductCategory) => {
                          setCategorySearchInput(nextCat);
                          const allowedAttrKeys = new Set(
                            (CATEGORY_ATTRIBUTE_SCHEMAS[nextCat] || []).map((f) => f.key)
                          );
                          const nextPools = buildProductSuggestionPools(
                            sellerProducts,
                            onlineCatalogItems,
                            nextCat
                          );
                          const subValidSet = new Set(
                            nextPools.subCategories.map((s) => s.value.toLowerCase())
                          );
                          setProductForm((prev) => {
                            const keptAttrs: Record<string, string> = {};
                            for (const [k, v] of Object.entries(prev.attributes || {})) {
                              if (allowedAttrKeys.has(k) && v) keptAttrs[k] = v;
                            }
                            const keepSub =
                              prev.subCategory && subValidSet.has(prev.subCategory.toLowerCase())
                                ? prev.subCategory
                                : '';
                            if (!editingProductId) {
                              const inferred = inferDefaultVariantMode(
                                nextCat,
                                prev.title,
                                keepSub
                              );
                              const keepQty = Math.max(
                                1,
                                prev.sizes.reduce(
                                  (s, sz) =>
                                    s + Math.max(0, Math.floor(Number(prev.sizeStock[sz]) || 0)),
                                  0
                                )
                              );
                              return {
                                ...prev,
                                category: nextCat,
                                subCategory: keepSub,
                                attributes: keptAttrs,
                                sizes: [inferred.defaultOption],
                                sizeStock: { [inferred.defaultOption]: keepQty },
                              };
                            }
                            return {
                              ...prev,
                              category: nextCat,
                              subCategory: keepSub,
                              attributes: keptAttrs,
                            };
                          });
                          if (!editingProductId) {
                            setVariantModeTouched(false);
                          }
                        };
                        const handlePickTitle = (opt: SuggestionOption) => {
                          const match = onlineCatalogItems.find(
                            (it) => it.title.toLowerCase() === opt.value.toLowerCase()
                          );
                          if (!match) return;
                          const matchedCat = normalizeCategory(match.category);
                          setCategorySearchInput(matchedCat);
                          setProductForm((prev) => ({
                            ...prev,
                            title: match.title,
                            brand: prev.brand.trim() ? prev.brand : match.brand,
                            category: matchedCat,
                            subCategory: prev.subCategory.trim()
                              ? prev.subCategory
                              : match.subCategory,
                            fabric: prev.fabric.trim()
                              ? prev.fabric
                              : match.detailLabel || match.subCategory,
                            mrp: prev.mrp > 0 ? prev.mrp : Math.round(match.mrp),
                            price: prev.price > 0 ? prev.price : Math.round(match.mrp),
                            description: prev.description.trim()
                              ? prev.description
                              : match.description,
                          }));
                        };
                        return (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  Product Title
                                </label>
                                <AutocompleteInput
                                  required
                                  minLength={2}
                                  maxLength={120}
                                  value={productForm.title}
                                  onChange={(val) =>
                                    setProductForm({ ...productForm, title: val })
                                  }
                                  onSelectOption={handlePickTitle}
                                  suggestions={pools.titles}
                                  placeholder="Type to see real model suggestions (e.g. iPhone 16, Samsung S25, Cotton Kurta, Basmati Rice...)"
                                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  Brand / Label
                                </label>
                                <AutocompleteInput
                                  required
                                  minLength={2}
                                  maxLength={60}
                                  value={productForm.brand}
                                  onChange={(val) =>
                                    setProductForm({ ...productForm, brand: val })
                                  }
                                  suggestions={pools.brands}
                                  placeholder="Type brand (e.g. Apple, Samsung, Nike...)"
                                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                              <div>
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  Department / Category
                                </label>
                                <AutocompleteInput
                                  required
                                  showDropdownChevron
                                  value={
                                    categorySearchInput &&
                                    (VALID_CATEGORIES as readonly string[]).includes(
                                      categorySearchInput
                                    )
                                      ? productForm.category
                                      : categorySearchInput
                                  }
                                  onChange={(val) => {
                                    setCategorySearchInput(val);
                                    const exact = VALID_CATEGORIES.find(
                                      (c) => c.toLowerCase() === val.trim().toLowerCase()
                                    );
                                    if (exact) handlePickCategory(exact);
                                  }}
                                  onSelectOption={(opt) => {
                                    const exact = VALID_CATEGORIES.find((c) => c === opt.value);
                                    if (exact) handlePickCategory(exact);
                                  }}
                                  suggestions={[
                                    ...registeredCategories.map((c) => ({
                                      value: c,
                                      label: c,
                                      meta: 'Your Registered Category',
                                      group: 'Registered',
                                    })),
                                    ...pools.categories.filter(
                                      (opt) =>
                                        !registeredCategories.includes(opt.value as ProductCategory)
                                    ),
                                  ]}
                                  maxVisible={12}
                                  placeholder="Type or pick category..."
                                  className="w-full min-h-[44px] pl-3 pr-8 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none bg-white"
                                />
                                {!registeredCategories.includes(productForm.category) && (
                                  <p className="mt-1 text-[11px] text-[#9E1B32]">
                                    Publishing will also register your store for{' '}
                                    <span className="font-semibold">{productForm.category}</span>.
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  Sub-Category
                                </label>
                                <AutocompleteInput
                                  required
                                  minLength={2}
                                  maxLength={60}
                                  showDropdownChevron
                                  value={productForm.subCategory}
                                  onChange={(val) =>
                                    setProductForm({ ...productForm, subCategory: val })
                                  }
                                  suggestions={pools.subCategories}
                                  placeholder={formCategoryMeta.subCategoryPlaceholder}
                                  className="w-full min-h-[44px] pl-3 pr-8 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  {formCategoryMeta.colorLabel}
                                </label>
                                <AutocompleteInput
                                  required
                                  maxLength={40}
                                  showDropdownChevron
                                  value={productForm.color}
                                  onChange={(val) =>
                                    setProductForm({ ...productForm, color: val })
                                  }
                                  suggestions={pools.colors}
                                  placeholder={formCategoryMeta.colorPlaceholder}
                                  className="w-full min-h-[44px] pl-3 pr-8 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                  {formCategoryMeta.specLabel}
                                </label>
                                <AutocompleteInput
                                  required
                                  minLength={2}
                                  maxLength={60}
                                  value={productForm.fabric}
                                  onChange={(val) =>
                                    setProductForm({ ...productForm, fabric: val })
                                  }
                                  suggestions={pools.specs}
                                  placeholder={formCategoryMeta.specPlaceholder}
                                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                />
                              </div>
                            </div>
                          </>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#4A453F] mb-1">
                            Selling Price (INR)
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            max={1000000}
                            value={productForm.price}
                            onChange={(e) =>
                              setProductForm({ ...productForm, price: Number(e.target.value) })
                            }
                            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#4A453F] mb-1">
                            MRP (INR)
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            max={1000000}
                            value={productForm.mrp}
                            onChange={(e) =>
                              setProductForm({ ...productForm, mrp: Number(e.target.value) })
                            }
                            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#4A453F] mb-1">
                            Listing Status
                          </label>
                          <select
                            value={productForm.status}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                status: e.target.value as 'active' | 'paused',
                              })
                            }
                            className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none bg-white"
                          >
                            <option value="active">Active (Live)</option>
                            <option value="paused">Paused (Hidden)</option>
                          </select>
                        </div>
                      </div>

                      {/* Dynamic Category-Specific Attributes (e.g. Batch & Expiry for Medicines, Expiry for Groceries, Fit & Wash Care for Apparel) */}
                      {(() => {
                        const categoryFields =
                          CATEGORY_ATTRIBUTE_SCHEMAS[productForm.category] || [];
                        if (categoryFields.length === 0) return null;
                        return (
                          <div className="border border-[#E7E3DC] bg-[#FAF9F7] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#171514]">
                                {formCategoryMeta.shortTitle} Specific Details
                              </span>
                              <span className="text-[11px] text-[#6A625A]">
                                Tailored fields for {productForm.category}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                              {categoryFields.map((field) => {
                                const val = productForm.attributes?.[field.key] || '';
                                const updateAttr = (nextVal: string) =>
                                  setProductForm((prev) => ({
                                    ...prev,
                                    attributes: {
                                      ...(prev.attributes || {}),
                                      [field.key]: nextVal,
                                    },
                                  }));
                                return (
                                  <div key={field.key}>
                                    <label className="block text-xs font-medium text-[#4A453F] mb-1">
                                      {field.label}
                                      {field.required ? ' *' : ''}
                                    </label>
                                    {field.type === 'select' && field.options ? (
                                      <select
                                        required={field.required}
                                        value={val}
                                        onChange={(e) => updateAttr(e.target.value)}
                                        className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#DCD5CA] bg-white focus:border-[#171514] focus:outline-none"
                                      >
                                        <option value="">Select {field.label}...</option>
                                        {field.options.map((opt) => (
                                          <option key={opt} value={opt}>
                                            {opt}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <input
                                        type={field.type === 'month' ? 'month' : 'text'}
                                        required={field.required}
                                        maxLength={100}
                                        value={val}
                                        onChange={(e) => updateAttr(e.target.value)}
                                        placeholder={field.placeholder || ''}
                                        className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Smart Single-Variant (Free Size / Standard) OR Multi-Option Stock Matrix */}
                      <div className="border border-[#E7E3DC] bg-[#FAF9F7] p-4 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="block text-xs font-semibold text-[#171514]">
                                {isFormSingleVariant
                                  ? 'Stock Quantity (No Sizes / Single Variant) *'
                                  : `Available ${formCategoryMeta.variantLabel} & Stock Quantity *`}
                              </label>
                              <span className="text-[11px] font-medium px-2 py-0.5 bg-white border border-[#DCD5CA] text-[#4A453F]">
                                {isFormSingleVariant
                                  ? activeSingleVariantOption === 'Free Size'
                                    ? 'Default: Free Size'
                                    : 'Default: Standard (No Variants)'
                                  : formVariantInference.badgeText}
                              </span>
                            </div>
                            <p className="text-xs text-[#6A625A] mt-1">
                              {formVariantInference.helperText}
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums font-semibold text-[#171514]">
                            Total Stock: {formTotalStock} {formTotalStock === 1 ? 'unit' : 'units'}
                          </span>
                        </div>

                        {/* Mode Switcher: No Sizes / Single Option vs Multiple Sizes / Variants */}
                        <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E3DC] pb-3">
                          <button
                            type="button"
                            onClick={() => switchToSingleVariantMode()}
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                              isFormSingleVariant
                                ? 'bg-[#171514] text-white border-[#171514]'
                                : 'bg-white text-[#4A453F] border-[#DCD5CA] hover:border-[#171514]'
                            }`}
                          >
                            No Sizes / Single Option (
                            {formVariantInference.defaultOption === 'Free Size' ||
                            productForm.category === 'Apparel & Fashion'
                              ? 'Free Size'
                              : 'Standard'}
                            )
                          </button>
                          <button
                            type="button"
                            onClick={() => switchToMultiVariantMode()}
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                              !isFormSingleVariant
                                ? 'bg-[#171514] text-white border-[#171514]'
                                : 'bg-white text-[#4A453F] border-[#DCD5CA] hover:border-[#171514]'
                            }`}
                          >
                            Multiple {formCategoryMeta.variantLabel}s
                          </button>
                        </div>

                        {isFormSingleVariant ? (
                          <div className="bg-white border border-[#DCD5CA] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[#171514]">
                                  {activeSingleVariantOption === 'Free Size'
                                    ? 'Free Size Stock'
                                    : 'Available Units (No Variants)'}
                                </span>
                                <div className="inline-flex border border-[#E7E3DC] text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => switchToSingleVariantMode('Free Size')}
                                    className={`px-2 py-0.5 cursor-pointer transition-colors ${
                                      activeSingleVariantOption === 'Free Size'
                                        ? 'bg-[#171514] text-white font-medium'
                                        : 'bg-[#FAF9F7] text-[#6A625A] hover:text-[#171514]'
                                    }`}
                                  >
                                    Free Size
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => switchToSingleVariantMode('Standard')}
                                    className={`px-2 py-0.5 cursor-pointer transition-colors ${
                                      activeSingleVariantOption === 'Standard'
                                        ? 'bg-[#171514] text-white font-medium'
                                        : 'bg-[#FAF9F7] text-[#6A625A] hover:text-[#171514]'
                                    }`}
                                  >
                                    Standard
                                  </button>
                                </div>
                              </div>
                              <p className="text-[11px] text-[#6A625A]">
                                {activeSingleVariantOption === 'Free Size'
                                  ? 'Saved automatically as Free Size — buyers can order directly without picking a size.'
                                  : 'Saved as a single Standard item — buyers see live stock without unnecessary variant buttons.'}
                              </p>
                            </div>

                            <div className="inline-flex items-center border border-[#DCD5CA] shrink-0 self-start sm:self-center">
                              <button
                                type="button"
                                aria-label="Decrease available stock"
                                onClick={() =>
                                  updateFormSizeStock(
                                    activeSingleVariantOption,
                                    (productForm.sizeStock[activeSingleVariantOption] ?? 0) - 1
                                  )
                                }
                                disabled={(productForm.sizeStock[activeSingleVariantOption] ?? 0) <= 0}
                                className="min-w-[40px] min-h-[42px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] disabled:opacity-35 cursor-pointer"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                aria-label="Total available stock quantity"
                                value={productForm.sizeStock[activeSingleVariantOption] ?? 0}
                                onChange={(e) =>
                                  updateFormSizeStock(
                                    activeSingleVariantOption,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 min-h-[42px] text-center text-sm font-mono tabular-nums font-semibold text-[#171514] focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Increase available stock"
                                onClick={() =>
                                  updateFormSizeStock(
                                    activeSingleVariantOption,
                                    (productForm.sizeStock[activeSingleVariantOption] ?? 0) + 1
                                  )
                                }
                                className="min-w-[40px] min-h-[42px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap gap-2">
                              {formVariantOptions.map((sz) => {
                                const selected = productForm.sizes.includes(sz);
                                return (
                                  <motion.button
                                    key={sz}
                                    type="button"
                                    whileTap={{ scale: 0.94 }}
                                    onClick={() => toggleFormSize(sz)}
                                    className={`min-w-[52px] min-h-[44px] px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-[#171514] text-white border-[#171514]'
                                        : 'bg-white text-[#4A453F] border-[#DCD5CA] hover:border-[#171514]'
                                    }`}
                                  >
                                    {sz}
                                  </motion.button>
                                );
                              })}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                              {formVariantOptions
                                .filter((sz) => productForm.sizes.includes(sz))
                                .map((sz) => {
                                  const qty = productForm.sizeStock[sz] ?? 0;
                                  return (
                                    <div
                                      key={`qty-${sz}`}
                                      className="bg-white border border-[#DCD5CA] p-3 flex items-center justify-between gap-3"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-[#171514]">{sz}</p>
                                        <p
                                          className={`text-[11px] tabular-nums ${
                                            qty === 0 ? 'text-[#DC2626]' : 'text-[#6A625A]'
                                          }`}
                                        >
                                          {qty === 0 ? 'Out of stock' : `${qty} available`}
                                        </p>
                                      </div>
                                      <div className="inline-flex items-center border border-[#DCD5CA] shrink-0">
                                        <button
                                          type="button"
                                          aria-label={`Decrease stock for ${sz}`}
                                          onClick={() => updateFormSizeStock(sz, qty - 1)}
                                          disabled={qty <= 0}
                                          className="min-w-[36px] min-h-[38px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] disabled:opacity-35 cursor-pointer"
                                        >
                                          <Minus className="w-3.5 h-3.5" />
                                        </button>
                                        <input
                                          type="number"
                                          min={0}
                                          max={100000}
                                          aria-label={`Quantity available for ${sz}`}
                                          value={qty}
                                          onChange={(e) =>
                                            updateFormSizeStock(sz, Number(e.target.value))
                                          }
                                          className="w-16 min-h-[38px] text-center text-xs font-mono tabular-nums text-[#171514] focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          aria-label={`Increase stock for ${sz}`}
                                          onClick={() => updateFormSizeStock(sz, qty + 1)}
                                          className="min-w-[36px] min-h-[38px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] cursor-pointer"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          </>
                        )}
                      </div>

                      {/* Delivery Speed & Stock Available Pincode */}
                      <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-4 space-y-3">
                        {(() => {
                          const isQuickOnly =
                            productForm.category === 'Groceries & Essentials' ||
                            productForm.category === 'Food & Restaurants';
                          const currentDeliveryType: 'quick' | 'normal' = isQuickOnly
                            ? 'quick'
                            : productForm.attributes?.deliveryType === 'quick'
                              ? 'quick'
                              : 'normal';
                          return (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-[#171514]">
                                  Delivery Category
                                </label>
                                <span className="text-[10.5px] font-medium text-[#6A625A]">
                                  {isQuickOnly
                                    ? 'Locked to Quick Delivery for Groceries & Food'
                                    : 'Defaults to Normal Delivery unless you opt in to Quick'}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={isQuickOnly}
                                  onClick={() =>
                                    setProductForm((prev) => ({
                                      ...prev,
                                      attributes: {
                                        ...(prev.attributes || {}),
                                        deliveryType: 'normal',
                                      },
                                    }))
                                  }
                                  className={`px-3 py-2.5 border text-left text-xs transition-colors ${
                                    isQuickOnly ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                                  } ${
                                    currentDeliveryType === 'normal'
                                      ? 'border-[#171514] bg-[#171514] text-white'
                                      : 'border-[#DCD5CA] bg-white text-[#4A453F] hover:border-[#171514]'
                                  }`}
                                >
                                  <p className="font-semibold">Normal Delivery (Default)</p>
                                  <p className="text-[10.5px] opacity-85 mt-0.5">
                                    Standard courier / 2–7 days across India
                                  </p>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductForm((prev) => ({
                                      ...prev,
                                      attributes: {
                                        ...(prev.attributes || {}),
                                        deliveryType: 'quick',
                                      },
                                    }))
                                  }
                                  className={`px-3 py-2.5 border text-left text-xs transition-colors cursor-pointer ${
                                    currentDeliveryType === 'quick'
                                      ? 'border-[#047857] bg-[#ECFDF5] text-[#047857]'
                                      : 'border-[#DCD5CA] bg-white text-[#4A453F] hover:border-[#047857]'
                                  }`}
                                >
                                  <p className="font-semibold">Quick Delivery (Quick &amp; Normal)</p>
                                  <p className="text-[10.5px] opacity-85 mt-0.5">
                                    Shown in both Quick (nearby / same-PIN) and Normal Delivery tabs
                                  </p>
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E7E3DC]">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171514]">
                            <MapPin className="w-3.5 h-3.5 text-[#9E1B32]" />
                            <span>Stock Available Pincode</span>
                          </label>
                          {defaultSellerPincode &&
                            productForm.stockPincode !== defaultSellerPincode && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProductForm((prev) => ({
                                    ...prev,
                                    stockPincode: defaultSellerPincode,
                                  }))
                                }
                                className="text-[11px] font-semibold text-[#9E1B32] hover:underline cursor-pointer"
                              >
                                Use Seller Address PIN ({defaultSellerPincode})
                              </button>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <input
                            type="text"
                            maxLength={16}
                            value={productForm.stockPincode || ''}
                            onChange={(e) =>
                              setProductForm((prev) => ({
                                ...prev,
                                stockPincode: e.target.value.replace(/\s+/g, ''),
                              }))
                            }
                            placeholder={
                              defaultSellerPincode
                                ? `Default: ${defaultSellerPincode}`
                                : 'Enter 6-digit PIN code (e.g. 560001)'
                            }
                            className="w-full sm:w-56 min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                          />
                          <p className="text-[11px] text-[#6A625A] leading-relaxed">
                            Used to check nearby eligibility when{' '}
                            <strong className="text-[#171514]">Quick Delivery</strong> is enabled.
                            Products without Quick enabled always appear under{' '}
                            <strong className="text-[#171514]">Normal Delivery</strong>.
                            {defaultSellerPincode
                              ? ` Defaults to your seller address (${defaultSellerPincode}).`
                              : ' Set your store PIN code in Profile & Store to auto-fill.'}
                          </p>
                        </div>
                      </div>

                      {/* Attach Multiple Product Photographs (Real device uploads only — up to 6 photos) */}
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-xs font-semibold text-[#171514]">
                            Product Photographs * (Front, Back, Packaging &amp; Detail Angles)
                          </label>
                          <span className="text-xs font-mono tabular-nums text-[#6A625A]">
                            {productForm.imageUrls.length} / {SCHEMA_LIMITS.MAX_PRODUCT_IMAGES}{' '}
                            attached
                          </span>
                        </div>

                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragActive(true);
                          }}
                          onDragLeave={() => setDragActive(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragActive(false);
                            void handleAttachImageFiles(e.dataTransfer.files);
                          }}
                          className={`border border-dashed p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                            dragActive
                              ? 'border-[#9E1B32] bg-[#9E1B32]/5'
                              : 'border-[#CFC7BC] bg-[#FAF9F7]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#171514]">
                              <ImagePlus className="w-4 h-4 text-[#9E1B32]" />
                              <span>Attach one or multiple photos from your device</span>
                            </div>
                            <p className="text-xs text-[#6A625A] leading-relaxed">
                              Select up to {SCHEMA_LIMITS.MAX_PRODUCT_IMAGES} JPG, PNG, or WebP
                              images from your phone gallery, camera, tablet, or computer. Each
                              photo is automatically optimized and synced in Firebase.
                            </p>
                            {uploadingProgress && (
                              <p className="text-xs font-medium text-[#9E1B32] font-mono">
                                {uploadingProgress}
                              </p>
                            )}
                            {imageUploadError && (
                              <p className="text-xs text-[#DC2626]">{imageUploadError}</p>
                            )}
                          </div>

                          <div className="shrink-0">
                            <input
                              ref={fileInputRef}
                              type="file"
                              multiple
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => void handleAttachImageFiles(e.target.files)}
                              className="sr-only"
                              id="seller-product-photo-input"
                            />
                            <label
                              htmlFor="seller-product-photo-input"
                              className={`gloss-btn min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#171514] hover:bg-[#9E1B32] text-white cursor-pointer whitespace-nowrap ${
                                uploadingImage ||
                                productForm.imageUrls.length >= SCHEMA_LIMITS.MAX_PRODUCT_IMAGES
                                  ? 'opacity-55 pointer-events-none'
                                  : ''
                              }`}
                            >
                              <Upload className="w-4 h-4 shrink-0" />
                              <span>
                                {uploadingImage
                                  ? 'Uploading...'
                                  : productForm.imageUrls.length === 0
                                    ? 'Attach Photos'
                                    : 'Add More Photos'}
                              </span>
                            </label>
                          </div>
                        </div>

                        {productForm.imageUrls.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                            {productForm.imageUrls.map((imgRef, idx) => (
                              <div
                                key={`${imgRef}-${idx}`}
                                className={`group relative bg-[#F4F0EA] border overflow-hidden ${
                                  idx === 0 ? 'border-[#171514]' : 'border-[#E7E3DC]'
                                }`}
                              >
                                <div className="aspect-[3/4] overflow-hidden">
                                  <SmartImage
                                    src={imgRef}
                                    alt={`${productForm.title || 'Product'} photo ${idx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                </div>

                                <button
                                  type="button"
                                  aria-label={`Remove photo ${idx + 1}`}
                                  onClick={() => handleRemoveImage(idx)}
                                  className="absolute top-1.5 right-1.5 min-w-[30px] min-h-[30px] flex items-center justify-center bg-[#171514]/85 hover:bg-[#DC2626] text-white transition-colors cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>

                                {idx === 0 ? (
                                  <div className="px-2 py-1.5 bg-[#171514] text-white text-[11px] font-medium flex items-center justify-center gap-1">
                                    <Star className="w-3 h-3 fill-current text-[#E8D5B0]" />
                                    <span>Cover Photo</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetCoverImage(idx)}
                                    className="w-full px-2 py-1.5 bg-white hover:bg-[#F3EFEA] text-[11px] font-medium text-[#171514] border-t border-[#E7E3DC] transition-colors cursor-pointer"
                                  >
                                    Set as Cover
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {(analyzingImage || visionSuggestion) && (
                          <div className="bg-[#FAF9F7] border border-[#DCD5CA] p-3.5 sm:p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-semibold text-[#171514]">
                                <Sparkles
                                  className={`w-4 h-4 text-[#9E1B32] ${
                                    analyzingImage ? 'animate-spin' : ''
                                  }`}
                                />
                                <span>
                                  {analyzingImage
                                    ? 'DORA Python Vision analyzing product photo...'
                                    : visionSuggestion?.needsProductDetails
                                      ? 'DORA Python Vision · Color Detected (Enter Product Details)'
                                      : `DORA Python Vision Suggestion (${Math.round(
                                          (visionSuggestion?.confidence || 0.8) * 100
                                        )}% match)`}
                                </span>
                              </div>
                              {visionSuggestion && !visionSuggestion.needsProductDetails && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    applyVisionPredictionToForm(visionSuggestion, true);
                                    onNotify(
                                      visionSuggestion.isApparel
                                        ? `Applied DORA suggestions: ${visionSuggestion.color} · ${visionSuggestion.fabric} · ${visionSuggestion.clothType}`
                                        : `Applied DORA suggestions: ${visionSuggestion.color} · ${visionSuggestion.clothType || visionSuggestion.subCategory}`
                                    );
                                  }}
                                  className="px-3 py-1.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-[11px] font-medium cursor-pointer transition-colors"
                                >
                                  Apply Suggestions
                                </button>
                              )}
                            </div>

                            {visionSuggestion?.needsProductDetails && (
                              <div className="bg-[#FFFBEB] border border-[#F59E0B]/40 p-2.5 text-xs text-[#92400E] leading-relaxed">
                                {visionSuggestion.message ||
                                  'Could not confirm the exact product type from this photo alone. Please enter the product title and category manually.'}
                              </div>
                            )}

                            {visionSuggestion && (
                              <div className={`grid grid-cols-2 ${visionSuggestion.isApparel ? 'sm:grid-cols-4' : 'sm:grid-cols-2'} gap-2.5 text-xs`}>
                                <div className="bg-white border border-[#E7E3DC] p-2.5">
                                  <p className="text-[10px] uppercase tracking-wider text-[#6A625A]">
                                    Detected Color
                                  </p>
                                  <div className="flex items-center gap-1.5 mt-1 font-semibold text-[#171514]">
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-[#DCD5CA] shrink-0"
                                      style={{ backgroundColor: visionSuggestion.colorHex }}
                                    />
                                    <span className="truncate">{visionSuggestion.color || 'Not detected'}</span>
                                  </div>
                                </div>
                                {visionSuggestion.isApparel ? (
                                  <>
                                    <div className="bg-white border border-[#E7E3DC] p-2.5">
                                      <p className="text-[10px] uppercase tracking-wider text-[#6A625A]">
                                        Cloth Type
                                      </p>
                                      <p className="font-semibold text-[#171514] mt-1 truncate">
                                        {visionSuggestion.clothType} ({visionSuggestion.subCategory})
                                      </p>
                                    </div>
                                    <div className="bg-white border border-[#E7E3DC] p-2.5">
                                      <p className="text-[10px] uppercase tracking-wider text-[#6A625A]">
                                        Fabric Weave
                                      </p>
                                      <p className="font-semibold text-[#171514] mt-1 truncate">
                                        {visionSuggestion.fabric}
                                      </p>
                                    </div>
                                    <div className="bg-white border border-[#E7E3DC] p-2.5">
                                      <p className="text-[10px] uppercase tracking-wider text-[#6A625A]">
                                        Pattern &amp; Variant
                                      </p>
                                      <p className="font-semibold text-[#171514] mt-1 truncate">
                                        {visionSuggestion.pattern} · {visionSuggestion.defaultOption}
                                      </p>
                                    </div>
                                  </>
                                ) : (
                                  <div className="bg-white border border-[#E7E3DC] p-2.5">
                                    <p className="text-[10px] uppercase tracking-wider text-[#6A625A]">
                                      Detected Product / Category
                                    </p>
                                    <p className="font-semibold text-[#171514] mt-1 truncate">
                                      {visionSuggestion.category
                                        ? `${visionSuggestion.clothType || visionSuggestion.subCategory} · ${visionSuggestion.category}`
                                        : 'Manual selection needed'}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}

                            {visionSuggestion && lastUploadedPreviewUrl && visionSuggestion.isApparel && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57524C]">
                                <span>Quick alternatives:</span>
                                {(visionSuggestion.topClothTypes || []).map((c) => (
                                  <button
                                    key={c.clothType}
                                    type="button"
                                    onClick={() =>
                                      setProductForm((prev) => ({
                                        ...prev,
                                        subCategory: c.subCategory,
                                      }))
                                    }
                                    className="px-2 py-0.5 bg-white border border-[#DCD5CA] hover:border-[#171514] text-[#171514] cursor-pointer"
                                  >
                                    {c.subCategory}
                                  </button>
                                ))}
                                {(visionSuggestion.topFabrics || []).map((f) => (
                                  <button
                                    key={f.fabric}
                                    type="button"
                                    onClick={() =>
                                      setProductForm((prev) => ({ ...prev, fabric: f.fabric }))
                                    }
                                    className="px-2 py-0.5 bg-white border border-[#DCD5CA] hover:border-[#171514] text-[#171514] cursor-pointer"
                                  >
                                    {f.fabric}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runVisionAnalysisOnDataUrl(
                                      lastUploadedPreviewUrl,
                                      lastUploadedFileName,
                                      true
                                    )
                                  }
                                  className="ml-auto text-[#9E1B32] font-medium hover:underline cursor-pointer"
                                >
                                  Re-analyze Photo
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Product Description &amp; Specifications
                        </label>
                        <textarea
                          required
                          minLength={10}
                          maxLength={1000}
                          rows={3}
                          value={productForm.description}
                          onChange={(e) =>
                            setProductForm({ ...productForm, description: e.target.value })
                          }
                          placeholder="Describe key features, build quality, usage, warranty, or freshness details..."
                          className="w-full px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>

                      {productSaveError && (
                        <div className="p-3.5 border border-[#F5C2C7] bg-[#FDF2F2] text-xs text-[#9E1B32] leading-relaxed">
                          {productSaveError}
                        </div>
                      )}

                      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-[#EFECE6]">
                        <button
                          type="button"
                          onClick={() => setShowProductForm(false)}
                          className="min-h-[44px] px-4 py-2 text-sm text-[#57524C] hover:text-[#171514] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.98 }}
                          disabled={savingProduct || uploadingImage}
                          className="gloss-btn min-h-[46px] px-6 py-2.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                        >
                          {uploadingImage
                            ? 'Uploading Photo...'
                            : savingProduct
                              ? 'Saving to Firebase...'
                              : editingProductId
                                ? 'Save Listing'
                                : 'Publish Product'}
                        </motion.button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>

                {/* Registered Categories & Stock Categorization Bar */}
                <div className="bg-white border border-[#E7E3DC] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9E1B32]">
                        Categorized Inventory
                      </p>
                      <h3 className="text-base sm:text-lg font-semibold text-[#171514]">
                        Stock by Your Registered Categories ({registeredCategories.length})
                      </h3>
                      <p className="text-xs text-[#6A625A] mt-0.5">
                        Select any category below to manage its stock separately, or register an
                        additional category to expand your store.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRegisterCategoryModal(true)}
                      className="min-h-[40px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Register Another Category</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedStockCategory('all')}
                      className={`p-3 border text-left transition-all cursor-pointer ${
                        selectedStockCategory === 'all'
                          ? 'bg-[#171514] text-white border-[#171514]'
                          : 'bg-[#FAF9F7] text-[#171514] border-[#E5DFD6] hover:border-[#171514]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">All Registered Categories</span>
                        <Layers
                          className={`w-4 h-4 shrink-0 ${
                            selectedStockCategory === 'all' ? 'text-[#E8D5B0]' : 'text-[#9E1B32]'
                          }`}
                        />
                      </div>
                      <p
                        className={`mt-1.5 text-xs font-mono tabular-nums ${
                          selectedStockCategory === 'all' ? 'text-[#E8D5B0]' : 'text-[#57524C]'
                        }`}
                      >
                        {sellerProducts.length} SKUs · {totalInventoryUnits} units in stock
                      </p>
                    </button>

                    {stockByCategory.map((bucket) => {
                      const active = selectedStockCategory === bucket.category;
                      return (
                        <button
                          key={bucket.category}
                          type="button"
                          onClick={() => setSelectedStockCategory(bucket.category)}
                          className={`p-3 border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-[#FAF3F5] border-[#9E1B32] ring-1 ring-[#9E1B32]'
                              : 'bg-white border-[#E5DFD6] hover:border-[#171514]'
                          }`}
                        >
                          {bucket.tile && (
                            <div className="w-10 h-10 bg-[#F4F0EA] border border-[#E7E3DC] shrink-0 overflow-hidden">
                              <SmartImage
                                src={bucket.tile.thumbnailUrl}
                                alt={bucket.category}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs font-semibold truncate ${
                                active ? 'text-[#9E1B32]' : 'text-[#171514]'
                              }`}
                            >
                              {bucket.category}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-[#57524C] mt-0.5">
                              {bucket.products.length}{' '}
                              {bucket.products.length === 1 ? 'SKU' : 'SKUs'} · {bucket.totalUnits}{' '}
                              units
                            </p>
                            {bucket.outOfStockCount > 0 && (
                              <p className="text-[10px] font-medium text-[#9E1B32]">
                                {bucket.outOfStockCount} out of stock
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Categorized Inventory Sections (Grouped by Registered Category) */}
                {(() => {
                  const visibleBuckets =
                    selectedStockCategory === 'all'
                      ? stockByCategory
                      : stockByCategory.filter((b) => b.category === selectedStockCategory);

                  return (
                    <div className="space-y-5">
                      {visibleBuckets.map((bucket) => (
                        <div key={bucket.category} className="bg-white border border-[#E7E3DC]">
                          <div className="px-4 sm:px-6 py-4 border-b border-[#EFECE6] bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {bucket.tile && (
                                <div className="w-9 h-9 bg-[#F4F0EA] border border-[#E5DFD6] shrink-0 overflow-hidden">
                                  <SmartImage
                                    src={bucket.tile.thumbnailUrl}
                                    alt={bucket.category}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-semibold text-[#171514] truncate">
                                  {bucket.category}
                                </h3>
                                <p className="text-[11px] font-mono tabular-nums text-[#6A625A]">
                                  {bucket.products.length}{' '}
                                  {bucket.products.length === 1 ? 'SKU' : 'SKUs'} ·{' '}
                                  {bucket.totalUnits} total units · Stock value{' '}
                                  {formatINR(bucket.stockValue)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {selectedStockCategory !== 'all' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedStockCategory('all')}
                                  className="min-h-[34px] px-2.5 text-xs font-medium border border-[#DCD5CA] bg-white text-[#4A453F] hover:text-[#171514] cursor-pointer"
                                >
                                  All Categories
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenCreateProduct(bucket.category)}
                                className="min-h-[34px] px-3 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold cursor-pointer"
                              >
                                + Add to {bucket.tile?.shortTitle || bucket.category}
                              </button>
                            </div>
                          </div>

                          {bucket.products.length === 0 ? (
                            <div className="p-6 sm:p-8 text-center space-y-2.5">
                              <p className="text-sm text-[#6A625A]">
                                You are registered in{' '}
                                <span className="font-semibold text-[#171514]">
                                  {bucket.category}
                                </span>
                                , with no stock listed in this category yet.
                              </p>
                              <button
                                type="button"
                                onClick={() => handleOpenCreateProduct(bucket.category)}
                                className="min-h-[38px] px-4 border border-[#171514] text-xs font-semibold text-[#171514] hover:bg-[#171514] hover:text-white transition-colors cursor-pointer"
                              >
                                + Add First Product in {bucket.category}
                              </button>
                            </div>
                          ) : (
                            <>
                              {/* Mobile Card View */}
                              <div className="md:hidden divide-y divide-[#F4F0EA]">
                                {bucket.products.map((prod) => {
                                  const prodSizeStock = getProductSizeStock(prod);
                                  const prodImages = getProductImages(prod);
                                  const sizeSummary = prod.sizes
                                    .map((sz) => `${sz}: ${prodSizeStock[sz] ?? 0}`)
                                    .join(' · ');
                                  return (
                                    <div key={prod.productId} className="p-4 flex gap-3.5">
                                      <div className="relative w-16 h-22 bg-[#F4F0EA] shrink-0 overflow-hidden">
                                        <SmartImage
                                          src={prod.imageUrl}
                                          alt={prod.title}
                                          className="w-full h-full object-cover"
                                        />
                                        {prodImages.length > 1 && (
                                          <span className="absolute bottom-1 right-1 bg-[#171514]/80 text-white text-[10px] font-mono px-1 py-0.5 inline-flex items-center gap-0.5">
                                            <Images className="w-2.5 h-2.5" />
                                            {prodImages.length}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-2">
                                          <p className="font-medium text-sm text-[#171514] truncate">
                                            {prod.title}
                                          </p>
                                          <span
                                            className={`text-xs font-medium shrink-0 ${
                                              prod.stock <= 0
                                                ? 'text-[#9E1B32] font-semibold'
                                                : prod.status === 'active'
                                                  ? 'text-[#16A34A]'
                                                  : 'text-[#6A625A]'
                                            }`}
                                          >
                                            {prod.stock <= 0
                                              ? 'Out of Stock'
                                              : prod.status === 'active'
                                                ? 'Active'
                                                : 'Paused'}
                                          </span>
                                        </div>
                                        <p className="text-xs text-[#6A625A] mt-0.5 truncate">
                                          {prod.brand} · {prod.subCategory} · {prodImages.length}{' '}
                                          {prodImages.length === 1 ? 'photo' : 'photos'}
                                        </p>
                                        <p className="text-[11px] font-mono text-[#57524C] mt-1 tabular-nums truncate">
                                          {sizeSummary}
                                          {(prod.stockPincode || prod.sellerPostalCode)
                                            ? ` · Stock PIN ${prod.stockPincode || prod.sellerPostalCode}`
                                            : ''}
                                        </p>
                                        <div className="flex items-center justify-between mt-2">
                                          <div className="text-xs text-[#57524C] font-mono tabular-nums">
                                            <span className="font-semibold text-[#171514] text-sm">
                                              {formatINR(prod.price)}
                                            </span>{' '}
                                            · Total{' '}
                                            <span
                                              className={
                                                prod.stock <= 0
                                                  ? 'text-[#9E1B32] font-semibold'
                                                  : prod.stock <= 3
                                                    ? 'text-[#D97706]'
                                                    : ''
                                              }
                                            >
                                              {prod.stock}
                                            </span>{' '}
                                            · Sold {prod.soldCount}
                                          </div>
                                          <div className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              aria-label={`Add stock to ${prod.title}`}
                                              title="Increase stock by 1"
                                              onClick={async () => {
                                                const nextTotal = await increaseProductStock(
                                                  prod,
                                                  1
                                                );
                                                onNotify(
                                                  `Restocked "${prod.title}" — total stock is now ${nextTotal}.`
                                                );
                                              }}
                                              className="min-h-[36px] px-2 border border-[#DCD5CA] hover:border-[#171514] text-[11px] font-mono font-semibold text-[#171514] cursor-pointer"
                                            >
                                              +1
                                            </button>
                                            <button
                                              type="button"
                                              aria-label={`Edit ${prod.title}`}
                                              onClick={() => handleOpenEditProduct(prod)}
                                              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4A453F] hover:text-[#171514] cursor-pointer"
                                            >
                                              <Edit3 className="w-4 h-4" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={prod.stock <= 0}
                                              aria-label={`Mark ${prod.title} out of stock`}
                                              title={
                                                prod.stock <= 0
                                                  ? 'Already Out of Stock'
                                                  : 'Mark Out of Stock (keeps product in catalog)'
                                              }
                                              onClick={async () => {
                                                await markProductOutOfStock(prod);
                                                onNotify(
                                                  `Marked "${prod.title}" as Out of Stock. Add it again anytime to increase stock.`
                                                );
                                              }}
                                              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#8A8178] hover:text-[#DC2626] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Tablet & Desktop Table */}
                              <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                                  <thead>
                                    <tr className="border-b border-[#EFECE6] text-xs text-[#6A625A]">
                                      <th className="py-3 px-5 font-medium">Product</th>
                                      <th className="py-3 px-4 font-medium">
                                        Option Stock Breakdown
                                      </th>
                                      <th className="py-3 px-4 font-medium text-right">Price</th>
                                      <th className="py-3 px-4 font-medium text-right">
                                        Total Stock
                                      </th>
                                      <th className="py-3 px-4 font-medium text-right">Sold</th>
                                      <th className="py-3 px-4 font-medium">Status</th>
                                      <th className="py-3 px-5 font-medium text-right">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {bucket.products.map((prod) => {
                                      const prodSizeStock = getProductSizeStock(prod);
                                      const prodImages = getProductImages(prod);
                                      return (
                                        <tr
                                          key={prod.productId}
                                          className="border-b border-[#F4F0EA] last:border-b-0 hover:bg-[#FAF9F7] transition-colors"
                                        >
                                          <td className="py-3 px-5">
                                            <div className="flex items-center gap-3">
                                              <div className="relative w-10 h-13 bg-[#F4F0EA] shrink-0 overflow-hidden">
                                                <SmartImage
                                                  src={prod.imageUrl}
                                                  alt={prod.title}
                                                  className="w-full h-full object-cover"
                                                />
                                                {prodImages.length > 1 && (
                                                  <span className="absolute bottom-0 right-0 bg-[#171514]/85 text-white text-[9px] font-mono px-1">
                                                    {prodImages.length}
                                                  </span>
                                                )}
                                              </div>
                                              <div className="min-w-0">
                                                <p className="font-medium text-[#171514] truncate max-w-[210px]">
                                                  {prod.title}
                                                </p>
                                                <p className="text-xs text-[#6A625A]">
                                                  {prod.brand} · {prod.subCategory}
                                                </p>
                                              </div>
                                            </div>
                                          </td>
                                          <td className="py-3 px-4">
                                            <p className="text-xs font-mono tabular-nums text-[#4A453F]">
                                              {prod.sizes
                                                .map((sz) => `${sz}: ${prodSizeStock[sz] ?? 0}`)
                                                .join(' · ')}
                                            </p>
                                            <p className="text-[11px] text-[#787067] mt-0.5 flex flex-wrap items-center gap-1.5">
                                              <span>
                                                {prodImages.length}{' '}
                                                {prodImages.length === 1 ? 'photo' : 'photos'}{' '}
                                                attached
                                              </span>
                                              {(prod.stockPincode || prod.sellerPostalCode) && (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FAF9F7] border border-[#E7E3DC] font-mono text-[10px] text-[#171514]">
                                                  <MapPin className="w-2.5 h-2.5 text-[#9E1B32]" />
                                                  PIN {prod.stockPincode || prod.sellerPostalCode}
                                                </span>
                                              )}
                                            </p>
                                          </td>
                                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#171514]">
                                            {formatINR(prod.price)}
                                          </td>
                                          <td
                                            className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${
                                              prod.stock <= 0
                                                ? 'text-[#9E1B32] font-semibold'
                                                : prod.stock <= 3
                                                  ? 'text-[#D97706]'
                                                  : 'text-[#171514]'
                                            }`}
                                          >
                                            {prod.stock}
                                          </td>
                                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#57524C]">
                                            {prod.soldCount}
                                          </td>
                                          <td className="py-3 px-4">
                                            <span
                                              className={`text-xs font-medium ${
                                                prod.stock <= 0
                                                  ? 'text-[#9E1B32] font-semibold'
                                                  : prod.status === 'active'
                                                    ? 'text-[#16A34A]'
                                                    : 'text-[#6A625A]'
                                              }`}
                                            >
                                              {prod.stock <= 0
                                                ? 'Out of Stock'
                                                : prod.status === 'active'
                                                  ? 'Active'
                                                  : 'Paused'}
                                            </span>
                                          </td>
                                          <td className="py-3 px-5 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                aria-label={`Add stock to ${prod.title}`}
                                                title="Increase stock by 1"
                                                onClick={async () => {
                                                  const nextTotal = await increaseProductStock(
                                                    prod,
                                                    1
                                                  );
                                                  onNotify(
                                                    `Restocked "${prod.title}" — total stock is now ${nextTotal}.`
                                                  );
                                                }}
                                                className="px-2 py-1 border border-[#DCD5CA] hover:border-[#171514] text-xs font-mono font-semibold text-[#171514] cursor-pointer"
                                              >
                                                +1 Stock
                                              </button>
                                              <button
                                                type="button"
                                                aria-label={`Edit ${prod.title}`}
                                                onClick={() => handleOpenEditProduct(prod)}
                                                className="p-2 text-[#4A453F] hover:text-[#171514] cursor-pointer"
                                              >
                                                <Edit3 className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={prod.stock <= 0}
                                                aria-label={`Mark ${prod.title} out of stock`}
                                                title={
                                                  prod.stock <= 0
                                                    ? 'Already Out of Stock'
                                                    : 'Mark Out of Stock (keeps product in catalog)'
                                                }
                                                onClick={async () => {
                                                  await markProductOutOfStock(prod);
                                                  onNotify(
                                                    `Marked "${prod.title}" as Out of Stock. Add it again anytime to increase stock.`
                                                  );
                                                }}
                                                className="p-2 text-[#8A8178] hover:text-[#DC2626] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </GlossyViewTransition>
            )}

            {/* ================= TAB 4: ACCOUNTS & PAYOUTS ================= */}
            {activeTab === 'accounts' && (
              <GlossyViewTransition key="seller-accounts" className="space-y-5 sm:space-y-6">
                {/* Accounting Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
                  <GlossySurface lift className="bg-white border border-[#E7E3DC] p-5">
                    <p className="text-xs text-[#6A625A] mb-1">Total Gross Revenue</p>
                    <p className="text-2xl font-semibold font-mono tabular-nums text-[#171514]">
                      {formatINR(analytics.grossSales)}
                    </p>
                  </GlossySurface>
                  <GlossySurface lift className="bg-white border border-[#E7E3DC] p-5">
                    <p className="text-xs text-[#6A625A] mb-1">Marketplace Fee (8%)</p>
                    <p className="text-2xl font-semibold font-mono tabular-nums text-[#D97706]">
                      -{formatINR(analytics.totalCommission)}
                    </p>
                  </GlossySurface>
                  <GlossySurface lift className="bg-white border border-[#E7E3DC] p-5">
                    <p className="text-xs text-[#6A625A] mb-1">Settled Payouts</p>
                    <p className="text-2xl font-semibold font-mono tabular-nums text-[#171514]">
                      {formatINR(analytics.settledPayouts)}
                    </p>
                  </GlossySurface>
                  <GlossySurface lift className="bg-white border border-[#171514] p-5">
                    <p className="text-xs text-[#9E1B32] font-medium mb-1">Available to Withdraw</p>
                    <p className="text-2xl font-semibold font-mono tabular-nums text-[#16A34A]">
                      {formatINR(analytics.availableBalance)}
                    </p>
                  </GlossySurface>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
                  {/* Withdraw Earnings Form */}
                  <form
                    onSubmit={handleRequestPayout}
                    className="bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#9E1B32]" />
                      <h3 className="text-base font-semibold text-[#171514]">
                        Request Earnings Settlement
                      </h3>
                    </div>
                    <p className="text-xs text-[#6A625A]">
                      Withdraw available balance to your verified bank account or UPI handle.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Amount (INR)
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={Math.max(1, analytics.availableBalance)}
                          value={withdrawAmount}
                          onChange={(e) => setWithdrawAmount(e.target.value)}
                          placeholder={String(analytics.availableBalance || 0)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Transfer Rail
                        </label>
                        <select
                          value={withdrawMethod}
                          onChange={(e) => setWithdrawMethod(e.target.value as PayoutMethod)}
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] bg-white focus:border-[#171514] focus:outline-none"
                        >
                          <option value="Bank Transfer">Bank Transfer (NEFT/IMPS)</option>
                          <option value="UPI Instant">UPI Instant</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1">
                        Ledger Note (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={withdrawNote}
                        onChange={(e) => setWithdrawNote(e.target.value)}
                        placeholder="Settlement note"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>

                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.98 }}
                      disabled={requestingPayout || analytics.availableBalance <= 0}
                      className="gloss-btn w-full min-h-[46px] bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {requestingPayout
                        ? 'Initiating Payout...'
                        : analytics.availableBalance <= 0
                          ? 'No Balance Available Yet'
                          : 'Initiate Payout Transfer'}
                    </motion.button>
                  </form>

                  {/* Private Bank / GST Settings */}
                  <form
                    onSubmit={handleSaveBankDetails}
                    className="bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-[#9E1B32]" />
                        <h3 className="text-base font-semibold text-[#171514]">
                          Bank, UPI &amp; GST Tax Profile
                        </h3>
                      </div>
                      <span className="text-xs text-[#6A625A]">Private · Owner-Only</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Account Holder Name
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={beneficiaryName}
                          onChange={(e) => setBeneficiaryName(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Bank Name
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Acct Last 4
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={4}
                          value={accountLast4}
                          onChange={(e) => setAccountLast4(e.target.value.replace(/\D/g, ''))}
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          IFSC
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={16}
                          value={ifscCode}
                          onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Cycle
                        </label>
                        <select
                          value={settlementCycle}
                          onChange={(e) => setSettlementCycle(e.target.value as SettlementCycle)}
                          className="w-full min-h-[44px] px-2 py-2 text-xs sm:text-sm border border-[#DCD5CA] bg-white focus:border-[#171514] focus:outline-none"
                        >
                          <option value="Instant">Instant</option>
                          <option value="T+2 Days">T+2 Days</option>
                          <option value="Weekly">Weekly</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          UPI Handle
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="name@bank"
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          GSTIN Number
                        </label>
                        <input
                          type="text"
                          maxLength={20}
                          value={gstNumber}
                          onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                          placeholder="Optional GSTIN"
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                    </div>

                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.98 }}
                      disabled={savingBank}
                      className="gloss-btn w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#171514] hover:bg-[#2F2A27] text-white text-sm font-medium cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingBank ? 'Saving...' : 'Update Settlement Profile'}</span>
                    </motion.button>
                  </form>
                </div>

                {/* Payout Settlement Ledger — Mobile Cards + Tablet/Desktop Table */}
                <div className="bg-white border border-[#E7E3DC]">
                  <div className="px-4 sm:px-6 py-4 border-b border-[#EFECE6]">
                    <h3 className="text-base font-semibold text-[#171514]">
                      Payout Settlement Ledger ({sellerPayouts.length})
                    </h3>
                  </div>
                  {sellerPayouts.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#6A625A]">
                      No payout withdrawals initiated yet.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Card View */}
                      <div className="md:hidden divide-y divide-[#F4F0EA]">
                        {sellerPayouts.map((pay) => (
                          <div key={pay.payoutId} className="p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-[#171514]">
                                {pay.referenceNo}
                              </span>
                              <span className="text-xs capitalize font-medium text-[#16A34A]">
                                {pay.status}
                              </span>
                            </div>
                            <p className="text-xs text-[#57524C]">
                              {pay.method} · {pay.destinationMasked}
                            </p>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-xs text-[#6A625A]">
                                {formatTimestamp(pay.createdAt)}
                              </span>
                              <div className="flex items-center gap-3">
                                <span className="font-mono tabular-nums font-semibold text-sm text-[#171514]">
                                  {formatINR(pay.amount)}
                                </span>
                                {pay.status !== 'settled' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await markPayoutSettled(pay.payoutId);
                                      onNotify(`Payout ${pay.referenceNo} marked settled.`);
                                    }}
                                    className="min-h-[36px] text-xs font-semibold text-[#9E1B32] hover:underline cursor-pointer"
                                  >
                                    Confirm Settled
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Tablet & Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-[#EFECE6] text-xs text-[#6A625A]">
                              <th className="py-3 px-5 font-medium">Reference</th>
                              <th className="py-3 px-4 font-medium">Date</th>
                              <th className="py-3 px-4 font-medium">Destination</th>
                              <th className="py-3 px-4 font-medium text-right">Amount</th>
                              <th className="py-3 px-4 font-medium">Status</th>
                              <th className="py-3 px-5 font-medium text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sellerPayouts.map((pay) => (
                              <tr
                                key={pay.payoutId}
                                className="border-b border-[#F4F0EA] last:border-b-0"
                              >
                                <td className="py-3 px-5 font-mono text-xs font-medium text-[#171514]">
                                  {pay.referenceNo}
                                </td>
                                <td className="py-3 px-4 text-[#57524C]">
                                  {formatTimestamp(pay.createdAt)}
                                </td>
                                <td className="py-3 px-4 text-[#171514]">
                                  {pay.method} · {pay.destinationMasked}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#171514]">
                                  {formatINR(pay.amount)}
                                </td>
                                <td className="py-3 px-4 capitalize font-medium text-[#16A34A]">
                                  {pay.status}
                                </td>
                                <td className="py-3 px-5 text-right">
                                  {pay.status !== 'settled' ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await markPayoutSettled(pay.payoutId);
                                        onNotify(`Payout ${pay.referenceNo} marked settled.`);
                                      }}
                                      className="text-xs font-semibold text-[#9E1B32] hover:underline cursor-pointer"
                                    >
                                      Confirm Settled
                                    </button>
                                  ) : (
                                    <span className="text-xs text-[#6A625A]">Completed</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </GlossyViewTransition>
            )}

            {/* ================= TAB: NEARBY LOCATION-BASED ORDER ALERTS ================= */}
            {activeTab === 'nearby' && (
              <GlossyViewTransition key="seller-nearby">
                <div className="space-y-5">
                  {!loadingSellerKyc && !hasValidSellerKyc && (
                    <GovernmentProofSection
                      vendorRole="seller"
                      businessName={sellerStore.storeName}
                      defaultLegalName={firebaseUser.displayName || ''}
                      kycRecord={sellerKyc}
                      loading={loadingSellerKyc}
                      onSubmitted={(rec) => setSellerKyc(rec)}
                      onNotify={onNotify}
                      compact
                    />
                  )}
                  <VendorNearbyAlertsPanel
                    vendorId={firebaseUser.uid}
                    vendorType="seller"
                    businessName={sellerStore.storeName}
                    ownerName={firebaseUser.displayName || sellerStore.storeName}
                    categories={Array.from(
                      new Set([
                        sellerStore.categoryFocus,
                        ...sellerProducts.map((p) => String(p.category || '')),
                      ].filter(Boolean))
                    )}
                    defaultCity={sellerStore.city}
                    kycVerifiedOrSubmitted={hasValidSellerKyc}
                    onAccepted={async (broadcast) => {
                      const matchingOrder = sellerOrders.find(
                        (o) => o.orderId === broadcast.referenceId && o.status === 'placed'
                      );
                      if (matchingOrder) {
                        await advanceOrderStatusBySeller(matchingOrder, 'confirmed');
                      }
                    }}
                    onNotify={onNotify}
                  />
                </div>
              </GlossyViewTransition>
            )}

            {/* ================= TAB 5: STORE SETTINGS & GOVERNMENT PROOF ================= */}
            {activeTab === 'settings' && (
              <GlossyViewTransition key="seller-settings">
                <div className="max-w-2xl space-y-6">
                  <GovernmentProofSection
                    vendorRole="seller"
                    businessName={sellerStore.storeName}
                    defaultLegalName={firebaseUser.displayName || ''}
                    kycRecord={sellerKyc}
                    loading={loadingSellerKyc}
                    onSubmitted={(rec) => setSellerKyc(rec)}
                    onNotify={onNotify}
                  />
                <form
                  onSubmit={handleSaveSellerUserProfile}
                  className="bg-white border border-[#E7E3DC] p-5 sm:p-8 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xl font-semibold text-[#171514] inline-flex items-center gap-2">
                        <UserIcon className="w-5 h-5 text-[#9E1B32]" />
                        <span>Edit User Profile (Seller Account)</span>
                      </h3>
                      <p className="text-xs text-[#6A625A] mt-1">
                        Update your personal name, mobile number, and address linked to{' '}
                        <span className="font-mono">{firebaseUser.email}</span>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={locatingProfileGps}
                      onClick={() => void handleDetectProfileGps()}
                      className="min-h-[36px] px-3 border border-[#DCD5CA] bg-[#FAF9F7] hover:border-[#171514] text-xs font-medium text-[#171514] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {locatingProfileGps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5 text-[#9E1B32]" />
                      )}
                      <span>{locatingProfileGps ? 'Detecting...' : 'Use My GPS'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={profileDisplayName}
                        onChange={(e) => setProfileDisplayName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        maxLength={24}
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                      Personal / Dispatch Street Address
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={profileAddressLine}
                      onChange={(e) => setProfileAddressLine(e.target.value)}
                      placeholder="House / Building, Street, Area"
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        City
                      </label>
                      <AutocompleteInput
                        maxLength={80}
                        value={profileCity}
                        onChange={(val) => setProfileCity(val)}
                        suggestions={MAJOR_INDIAN_CITIES.map((c) => ({ value: c, group: 'City' }))}
                        placeholder="Type city..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        PIN Code
                      </label>
                      <input
                        type="text"
                        maxLength={16}
                        value={profilePostalCode}
                        onChange={(e) => setProfilePostalCode(e.target.value.replace(/\s+/g, ''))}
                        placeholder="e.g. 560001"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                  </div>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    disabled={savingUserProfile}
                    className="gloss-btn w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingUserProfile ? 'Saving...' : 'Save User Profile'}</span>
                  </motion.button>
                </form>

                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-white border border-[#E7E3DC] p-5 sm:p-8 space-y-5"
                >
                  <div>
                    <h3 className="text-xl font-semibold text-[#171514]">
                      Public Storefront Profile
                    </h3>
                    <p className="text-xs text-[#6A625A] mt-1">
                      Displayed alongside your products on the D-Zone marketplace. Your store PIN
                      code is used as the default stock pincode for new listings.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        Store Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        City / Warehouse Location
                      </label>
                      <AutocompleteInput
                        required
                        minLength={2}
                        maxLength={80}
                        value={storeCity}
                        onChange={(val) => setStoreCity(val)}
                        suggestions={MAJOR_INDIAN_CITIES.map((c) => ({ value: c, group: 'City' }))}
                        placeholder="Type city..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        Store / Warehouse Address
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={storeAddressLine}
                        onChange={(e) => setStoreAddressLine(e.target.value)}
                        placeholder="Shop No, Street, Locality"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                        Store PIN Code (Default Stock)
                      </label>
                      <input
                        type="text"
                        maxLength={16}
                        value={storePostalCode}
                        onChange={(e) => setStorePostalCode(e.target.value.replace(/\s+/g, ''))}
                        placeholder="e.g. 560001"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                      Specialty Focus
                    </label>
                    <AutocompleteInput
                      value={categoryFocusInput}
                      onChange={(val) => {
                        setCategoryFocusInput(val);
                        const exact = VALID_CATEGORY_FOCUSES.find(
                          (c) => c.toLowerCase() === val.trim().toLowerCase()
                        );
                        if (exact) setCategoryFocus(exact);
                      }}
                      onSelectOption={(opt) => {
                        const exact = VALID_CATEGORY_FOCUSES.find((c) => c === opt.value);
                        if (exact) {
                          setCategoryFocus(exact);
                          setCategoryFocusInput(exact);
                        }
                      }}
                      suggestions={VALID_CATEGORY_FOCUSES.map((c) => ({
                        value: c,
                        group: 'Department',
                      }))}
                      showDropdownChevron
                      placeholder="Type specialty department..."
                      className="w-full min-h-[44px] px-3.5 py-2.5 pr-9 text-sm border border-[#DCD5CA] bg-white focus:border-[#171514] focus:outline-none"
                    />
                  </div>

                  <div className="p-4 bg-[#FAF9F7] border border-[#E7E3DC] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#171514]">
                          Registered Selling Categories ({registeredCategories.length})
                        </p>
                        <p className="text-[11px] text-[#6A625A]">
                          Your stock &amp; nearby customer order alerts are categorized across all
                          departments registered below.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowRegisterCategoryModal(true)}
                        className="min-h-[36px] px-3 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Register Another Category</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {registeredCategories.map((cat) => (
                        <span
                          key={cat}
                          className="px-2.5 py-1 text-xs font-medium bg-white border border-[#DCD5CA] text-[#171514] inline-flex items-center gap-1.5"
                        >
                          <Check className="w-3 h-3 text-[#16A34A]" />
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                      Store Tagline
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                    />
                  </div>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    disabled={savingStore}
                    className="gloss-btn w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingStore ? 'Saving...' : 'Save Store Profile'}</span>
                  </motion.button>
                </form>
                </div>
              </GlossyViewTransition>
            )}
          </AnimatePresence>
        </section>
      </div>

      <AddWithAgentModal
        open={showAgentModal}
        mode="product"
        sellerId={firebaseUser.uid}
        context={{ storeName: sellerStore.storeName }}
        onClose={() => setShowAgentModal(false)}
        onApplyDraft={(draft) => handleApplyAgentDraft(draft as ProductAgentDraft)}
        onPublishDraft={(draft) => handlePublishAgentProduct(draft as ProductAgentDraft)}
      />

      <CancelOrderModal
        isOpen={Boolean(cancelTarget)}
        actor="seller"
        orderNumber={cancelTarget?.orderNumber || ''}
        productTitle={cancelTarget?.productTitle || ''}
        submitting={cancellingOrder}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmSellerCancel}
      />

      <RegisterSellerCategoryModal
        isOpen={showRegisterCategoryModal}
        sellerStore={sellerStore}
        registeredCategories={registeredCategories}
        sellerProducts={sellerProducts}
        onClose={() => setShowRegisterCategoryModal(false)}
        onRegistered={(updatedCats, newlyAdded) => {
          setExtraRegisteredCats(updatedCats);
          if (newlyAdded.length > 0) {
            setActiveTab('catalog');
            setSelectedStockCategory(newlyAdded[0]);
          }
          onNotify(
            newlyAdded.length === 1
              ? `Registered your store for "${newlyAdded[0]}". Your stock is now organized by category!`
              : `Registered ${newlyAdded.length} new categories (${newlyAdded.join(', ')}).`
          );
        }}
      />
      </div>
    </div>
  );
}
