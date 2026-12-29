import { AnimatePresence, motion } from 'motion/react';
import {
  Armchair,
  Baby,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  HeartPulse,
  Home,
  Laptop,
  LayoutGrid,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Paperclip,
  PhoneCall,
  Plus,
  Search,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TicketPercent,
  Truck,
  Tv,
  User as UserIcon,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { fetchSellerScores } from '../lib/commerceOpsClient';
import {
  classifyProductDeliveryTab,
  getEffectiveStockPincode,
  type DeliverySpeedTab,
} from '../lib/deliveryZone';
import { subscribeRealtimeTopic } from '../lib/firebase';
import { formatINR, getDiscountPercent } from '../lib/format';
import {
  addShoppingListAllToCart,
  fetchShoppingList,
  fetchStoreCoupons,
  toggleShoppingListItem,
} from '../lib/storeService';
import {
  evaluateCatalogRegionAvailability,
  fetchPublicServiceRegions,
  type PublicServiceRegionConfig,
} from '../lib/serviceRegionClient';
import {
  logUserTrainingSignal,
  runPythonSmartSearch,
  type PythonSmartSearchResponse,
} from '../lib/pyModelClient';
import {
  detectBrowserGps,
  detectLocationSmart,
  fetchOnlineGeoVendors,
  getLocationPermissionState,
  type LocationPermissionState,
} from '../lib/geoDispatchClient';
import {
  fetchDeliveryPricingQuote,
  type DeliveryPricingQuote,
} from '../lib/deliveryPricingClient';
import {
  computeLocalSimilarProducts,
  fetchRecommendations,
  readRecentViewedProductIds,
} from '../lib/customerPrefsClient';
import { haversineKm } from '../lib/serviceEngine';
import {
  CATEGORY_TILES,
  getCategoryMeta,
  getDeliveryPromise,
  getFirstInStockSize,
  getProductImages,
  getProductSizeStock,
  isSingleVariantProduct,
  normalizeCategory,
  type CartItem,
  type CategoryTileMeta,
  type CouponOffer,
  type GarmentSize,
  type Product,
  type ProductCategory,
  type SellerScoreSummary,
  type ShoppingListItem,
  type StorefrontSection,
  type UserProfile,
  type VendorLocationProfile,
  type WishlistItem,
} from '../types';
import {
  buildProductSuggestionPools,
  MAJOR_INDIAN_CITIES,
} from '../lib/suggestionCatalog';
import { AutocompleteInput, type SuggestionOption } from './AutocompleteInput';
import { AnimatedStatusBadge } from './DeliveryStatusMotion';
import { GeoapifyMap } from './GeoapifyMap';
import { GlossySurface } from './GlossySurface';
import { SmartImage } from './SmartImage';

interface BuyerStorefrontProps {
  storefrontSection: StorefrontSection;
  products: Product[];
  loadingProducts: boolean;
  activeCategory: 'All' | ProductCategory;
  wishlist: WishlistItem[];
  cartItems?: CartItem[];
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onCategoryChange: (cat: 'All' | ProductCategory) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => Promise<void>;
  onBuyNow?: (product: Product, size: GarmentSize) => Promise<void>;
  onUpdateCartQuantity?: (cartItemId: string, quantity: number, verticalKey?: string) => Promise<void>;
  onToggleWishlist: (product: Product) => Promise<void>;
  onOpenWishlist: () => void;
  onOpenAccount: () => void;
  onOpenProfile?: () => void;
  onOpenAttachmentOrder: (desk: 'medicines' | 'kirana') => void;
}

type SortKey = 'featured' | 'discount-desc' | 'fastest' | 'price-asc' | 'price-desc' | 'popular';
type DealFilterKey =
  | 'all'
  | 'sameday'
  | 'under199'
  | 'under499'
  | 'range500_1999'
  | 'deals20'
  | 'veg'
  | 'fast30'
  | 'otc'
  | 'rx';

const GROCERIES_CATEGORY: ProductCategory = 'Groceries & Essentials';
const PHARMACY_CATEGORY: ProductCategory = 'Health & Wellness';
const FOOD_CATEGORY: ProductCategory = 'Food & Restaurants';

const CATEGORY_ICONS: Record<ProductCategory, typeof Shirt> = {
  'Groceries & Essentials': ShoppingBasket,
  'Food & Restaurants': UtensilsCrossed,
  'Mobiles & Tablets': Smartphone,
  'Apparel & Fashion': Shirt,
  'Electronics & Audio': Laptop,
  'TVs & Appliances': Tv,
  'Home & Kitchen': Home,
  'Beauty & Personal Care': Droplets,
  'Furniture & Decor': Armchair,
  'Sports & Mobility': Dumbbell,
  'Toys & Baby Care': Baby,
  'Health & Wellness': HeartPulse,
  'Books, Stationery & Auto': BookOpen,
};

function matchesStorefrontSection(category: ProductCategory, section: StorefrontSection): boolean {
  if (section === 'groceries') return category === GROCERIES_CATEGORY;
  if (section === 'pharmacy') return category === PHARMACY_CATEGORY;
  if (section === 'food') return category === FOOD_CATEGORY;
  return category !== GROCERIES_CATEGORY && category !== PHARMACY_CATEGORY && category !== FOOD_CATEGORY;
}

interface BubblyCategoryTileProps {
  tile: CategoryTileMeta;
  icon: typeof Shirt;
  thumbnailUrl: string;
  thumbnailFallbackUrl: string;
  isSelected: boolean;
  inStockCount: number;
  minPrice?: number;
  index: number;
  onSelect: () => void;
}

function BubblyCategoryTile({
  tile,
  icon: Icon,
  thumbnailUrl,
  thumbnailFallbackUrl,
  isSelected,
  inStockCount,
  minPrice,
  index,
  onSelect,
}: BubblyCategoryTileProps) {
  const tileRef = useRef<HTMLButtonElement | null>(null);

  const handleMouseMove = (e: MouseEvent<HTMLButtonElement>) => {
    const el = tileRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--gloss-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--gloss-y', `${e.clientY - rect.top}px`);
    el.style.setProperty('--gloss-opacity', '1');
  };

  const handleMouseLeave = () => {
    const el = tileRef.current;
    if (!el) return;
    el.style.setProperty('--gloss-opacity', '0');
  };

  return (
    <motion.button
      ref={tileRef}
      type="button"
      onClick={onSelect}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={{
        y: -4,
        scale: 1.02,
        transition: { type: 'spring', stiffness: 420, damping: 20 },
      }}
      whileTap={{
        scale: 0.96,
        y: -1,
        transition: { type: 'spring', stiffness: 520, damping: 22 },
      }}
      transition={{
        duration: 0.3,
        delay: Math.min(index * 0.02, 0.2),
        ease: [0.16, 1, 0.3, 1],
      }}
      className={`group relative w-full text-center rounded-2xl bg-white flex flex-col justify-between overflow-hidden cursor-pointer shadow-sm transition-shadow hover:shadow-md ${
        isSelected
          ? 'ring-2 ring-[#9E1B32] shadow-md'
          : 'border border-white/80'
      }`}
    >
      {/* Top crisp title */}
      <div className="px-2 pt-2.5 pb-1 flex flex-col items-center">
        <p className="text-[11px] sm:text-xs font-bold leading-snug text-[#171514] line-clamp-2 min-h-[2.2em] flex items-center justify-center">
          {tile.shortTitle}
        </p>
      </div>

      {/* Centered clean image */}
      <div className="relative w-full h-20 sm:h-24 px-2 pb-1.5 flex items-center justify-center">
        <SmartImage
          src={thumbnailUrl}
          fallbackSrc={thumbnailFallbackUrl}
          alt={tile.shortTitle}
          fallbackLabel={tile.shortTitle}
          className="w-full h-full object-contain transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110"
        />
        <span
          className={`absolute top-0.5 right-1.5 w-5 h-5 rounded-md flex items-center justify-center bg-gradient-to-br ${tile.orbGradient} text-white shadow-xs`}
        >
          <Icon className="w-3 h-3 stroke-[2.2]" />
        </span>
      </div>

      {/* Warm cream pastel bottom ribbon (matches reference layout in D-Zone palette) */}
      <div
        className={`w-full px-2 py-1.5 text-[10px] sm:text-[11px] font-bold truncate border-t ${
          isSelected
            ? 'bg-[#9E1B32] text-white border-[#9E1B32]'
            : 'bg-[#FFF6E5] text-[#171514] border-[#F5E8CE]'
        }`}
      >
        {inStockCount > 0 && typeof minPrice === 'number'
          ? `From ${formatINR(minPrice)}`
          : inStockCount > 0
            ? `${inStockCount} in stock`
            : tile.deliveryNote.replace(/^Delivery in\s*/i, '')}
      </div>
    </motion.button>
  );
}

function resolveCatalogBuyerLocation(
  searchLocation: string,
  buyerGeo: { city?: string; postalCode?: string },
  userProfile?: UserProfile | null
): { buyerCity: string; buyerPostalCode: string } {
  const cleanLoc = searchLocation.trim();
  const typedPin = /^\d{3,6}$/.test(cleanLoc) ? cleanLoc : '';
  if (typedPin) {
    const geoMatchedPin =
      buyerGeo.postalCode && buyerGeo.postalCode.replace(/\s+/g, '') === typedPin;
    return {
      buyerCity: geoMatchedPin ? buyerGeo.city || '' : '',
      buyerPostalCode: typedPin,
    };
  }
  if (cleanLoc.length >= 2) {
    return {
      buyerCity: cleanLoc,
      buyerPostalCode: buyerGeo.postalCode || '',
    };
  }
  return {
    buyerCity: buyerGeo.city || userProfile?.city || '',
    buyerPostalCode: buyerGeo.postalCode || userProfile?.postalCode || '',
  };
}

export function BuyerStorefront({
  storefrontSection,
  products,
  loadingProducts,
  activeCategory,
  wishlist,
  cartItems = [],
  userProfile,
  isSignedIn,
  onSelectStorefrontSection,
  onCategoryChange,
  onSelectProduct,
  onQuickAdd,
  onBuyNow,
  onUpdateCartQuantity,
  onToggleWishlist,
  onOpenWishlist,
  onOpenAccount,
  onOpenProfile,
  onOpenAttachmentOrder,
}: BuyerStorefrontProps) {
  const [deliverySpeedTab, setDeliverySpeedTab] = useState<DeliverySpeedTab>('normal');
  const [editingLocation, setEditingLocation] = useState(false);
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLocation, setSearchLocation] = useState(
    userProfile?.postalCode || userProfile?.city || ''
  );
  const [searchingPython, setSearchingPython] = useState(false);
  const [pythonProductResult, setPythonProductResult] =
    useState<PythonSmartSearchResponse | null>(null);
  const [visibleCount, setVisibleCount] = useState(36);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [dealFilter, setDealFilter] = useState<DealFilterKey>('all');
  const [foodCuisineFilter, setFoodCuisineFilter] = useState<string>('All');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [updatingCartId, setUpdatingCartId] = useState<string | null>(null);
  const [cardSelectedSize, setCardSelectedSize] = useState<Record<string, GarmentSize>>({});
  const [cardImageIndex, setCardImageIndex] = useState<Record<string, number>>({});
  const [feedbackKind, setFeedbackKind] = useState<'suggestion' | 'feedback'>('suggestion');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [sellerScores, setSellerScores] = useState<Record<string, SellerScoreSummary>>({});
  const [onlineSellers, setOnlineSellers] = useState<VendorLocationProfile[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<Product[]>([]);
  const [recommendedReason, setRecommendedReason] = useState<string>('');

  useEffect(() => {
    if (products.length === 0) return;
    let active = true;
    const local = computeLocalSimilarProducts({
      products,
      cartItems,
      viewedIds: readRecentViewedProductIds(),
      limit: 8,
    });
    setRecommendedProducts(local.products);
    setRecommendedReason(local.reason);
    void fetchRecommendations({ limit: 8 }).then((res) => {
      if (!active || !res || !Array.isArray(res.products) || res.products.length === 0) return;
      setRecommendedProducts(res.products);
      if (res.reason) setRecommendedReason(res.reason);
    });
    return () => {
      active = false;
    };
  }, [products.length, cartItems?.length, isSignedIn]);
  const [buyerGeo, setBuyerGeo] = useState<{
    lat: number;
    lng: number;
    label: string;
    city?: string;
    postalCode?: string;
    areaName?: string;
    formattedAddress?: string;
    accuracyMeters?: number;
    hasCoords: boolean;
    fromGps?: boolean;
  }>({
    lat: 12.9716,
    lng: 77.5946,
    label: userProfile?.city || '',
    city: userProfile?.city || '',
    postalCode: userProfile?.postalCode || '',
    areaName: '',
    formattedAddress: '',
    hasCoords: false,
    fromGps: false,
  });
  const [publicRegions, setPublicRegions] = useState<PublicServiceRegionConfig | null>(null);
  const [storeCoupons, setStoreCoupons] = useState<CouponOffer[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>([]);
  const [showShoppingListPanel, setShowShoppingListPanel] = useState(false);
  const [busyShoppingList, setBusyShoppingList] = useState(false);
  const [shoppingListNotice, setShoppingListNotice] = useState('');
  const [gpsPermission, setGpsPermission] = useState<LocationPermissionState>('prompt');
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');
  const [areaFuelQuote, setAreaFuelQuote] = useState<DeliveryPricingQuote | null>(null);
  const [showVerticalGeoMap, setShowVerticalGeoMap] = useState(true);
  const [selectedMapSellerId, setSelectedMapSellerId] = useState<string | null>(null);
  const [pinningGeo, setPinningGeo] = useState(false);
  const [sellerSearchQuery, setSellerSearchQuery] = useState('');
  const [selectedSellerFilterId, setSelectedSellerFilterId] = useState<string | null>(null);
  const skipNextSearchLocGeocodeRef = useRef(false);

  useEffect(() => {
    void fetchOnlineGeoVendors('seller')
      .then((list) => setOnlineSellers(list))
      .catch(() => {});
    void getLocationPermissionState().then(setGpsPermission);
  }, [storefrontSection]);

  useEffect(() => {
    const loadRegions = () => {
      void fetchPublicServiceRegions().then(setPublicRegions).catch(() => {});
    };
    loadRegions();
    void fetchStoreCoupons().then(setStoreCoupons).catch(() => {});
    return subscribeRealtimeTopic(['regions', 'admin'], loadRegions, 20000);
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      setShoppingList([]);
      return;
    }
    const loadList = () => {
      void fetchShoppingList().then(setShoppingList).catch(() => {});
    };
    loadList();
    return subscribeRealtimeTopic(['shopping_list'], loadList, 25000);
  }, [isSignedIn]);

  useEffect(() => {
    let active = true;
    const targetCity = buyerGeo.label && buyerGeo.label !== 'Pinned' && buyerGeo.label !== 'My GPS'
      ? buyerGeo.label
      : searchLocation.trim() || userProfile?.city || 'Bengaluru';
    const vert =
      storefrontSection === 'groceries'
        ? 'kirana'
        : storefrontSection === 'food'
          ? 'food'
          : storefrontSection === 'pharmacy'
            ? 'medicines'
            : 'marketplace';
    void fetchDeliveryPricingQuote({
      city: /^\d{6}$/.test(targetCity) ? '' : targetCity,
      postalCode: /^\d{6}$/.test(targetCity) ? targetCity : userProfile?.postalCode || '',
      vertical: vert,
      subtotal: 0,
    })
      .then((q) => {
        if (active) setAreaFuelQuote(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [buyerGeo.label, searchLocation, storefrontSection, userProfile?.city, userProfile?.postalCode]);

  const handleUseBrowserGps = async () => {
    setPinningGeo(true);
    setGpsErrorMsg('');
    try {
      const loc = await detectBrowserGps({
        city: searchLocation.trim() && !/^\d{6}$/.test(searchLocation.trim()) ? searchLocation.trim() : '',
        postalCode: /^\d{6}$/.test(searchLocation.trim()) ? searchLocation.trim() : '',
      });
      const label = [loc.areaName, loc.city].filter(Boolean).join(', ') || loc.postalCode || 'My GPS';
      setBuyerGeo({
        lat: loc.lat,
        lng: loc.lng,
        label,
        city: loc.city || '',
        postalCode: loc.postalCode || '',
        areaName: loc.areaName || '',
        formattedAddress: loc.formattedAddress || '',
        accuracyMeters: loc.accuracyMeters,
        hasCoords: true,
        fromGps: true,
      });
      if (loc.postalCode || loc.city) {
        skipNextSearchLocGeocodeRef.current = true;
        setSearchLocation(loc.postalCode || loc.city);
      }
      setGpsPermission('granted');
    } catch (err) {
      const perm = await getLocationPermissionState();
      setGpsPermission(perm);
      setGpsErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to access GPS. Allow browser Location permission and try again.'
      );
    } finally {
      setPinningGeo(false);
    }
  };

  const didAutoDetectLocationRef = useRef(false);

  // Auto-detect customer location once when app loads (silent GPS first, smart fallback second).
  useEffect(() => {
    if (didAutoDetectLocationRef.current) return;
    if (searchLocation.trim() || buyerGeo.fromGps) {
      didAutoDetectLocationRef.current = true;
      return;
    }
    didAutoDetectLocationRef.current = true;
    let active = true;
    const autoDetect = async () => {
      try {
        const loc = await detectBrowserGps({
          city: userProfile?.city || '',
          postalCode: userProfile?.postalCode || '',
        });
        if (!active) return;
        const label = [loc.areaName, loc.city].filter(Boolean).join(', ') || loc.postalCode || 'My GPS';
        setBuyerGeo({
          lat: loc.lat,
          lng: loc.lng,
          label,
          city: loc.city || '',
          postalCode: loc.postalCode || '',
          areaName: loc.areaName || '',
          formattedAddress: loc.formattedAddress || '',
          accuracyMeters: loc.accuracyMeters,
          hasCoords: true,
          fromGps: true,
        });
        if (loc.postalCode || loc.city) {
          skipNextSearchLocGeocodeRef.current = true;
          setSearchLocation((prev) => prev || loc.postalCode || loc.city);
        }
        setGpsPermission('granted');
      } catch {
        // Silently fall back to smart location lookup (profile/IP/default) without showing an error banner on initial load.
        try {
          const fallback = await detectLocationSmart({
            city: userProfile?.city || '',
            postalCode: userProfile?.postalCode || '',
          });
          if (!active) return;
          if (fallback.city || fallback.postalCode) {
            const label = [fallback.areaName, fallback.city].filter(Boolean).join(', ') || fallback.postalCode || 'Detected';
            setBuyerGeo({
              lat: fallback.lat,
              lng: fallback.lng,
              label,
              city: fallback.city || '',
              postalCode: fallback.postalCode || '',
              areaName: fallback.areaName || '',
              formattedAddress: fallback.formattedAddress || '',
              accuracyMeters: fallback.accuracyMeters,
              hasCoords: Math.abs(fallback.lat) > 0.001 || Math.abs(fallback.lng) > 0.001,
              fromGps: false,
            });
            skipNextSearchLocGeocodeRef.current = true;
            setSearchLocation((prev) => prev || fallback.postalCode || fallback.city);
          }
        } catch {
          // Ignore quietly; user can still set PIN/GPS manually
        }
      }
    };
    void autoDetect();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSearchQuery('');
    setSellerSearchQuery('');
    setSelectedSellerFilterId(null);
    setSelectedMapSellerId(null);
    setPythonProductResult(null);
    setVisibleCount(36);
    setDealFilter('all');
    setFoodCuisineFilter('All');
    if (storefrontSection === 'groceries' || storefrontSection === 'food') {
      setDeliverySpeedTab('quick');
    } else {
      setDeliverySpeedTab('normal');
    }
  }, [storefrontSection]);

  useEffect(() => {
    if (!searchLocation && (userProfile?.postalCode || userProfile?.city)) {
      setSearchLocation(userProfile.postalCode || userProfile.city || '');
    }
  }, [userProfile?.postalCode, userProfile?.city, searchLocation]);

  const scrollToCatalog = () => {
    window.setTimeout(() => {
      const el = document.getElementById('dzone-catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleSelectTile = (cat: 'All' | ProductCategory) => {
    onCategoryChange(cat);
    scrollToCatalog();
  };

  const handleRunPythonProductSearch = async (e?: FormEvent, scrollAfter = false) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    const loc = searchLocation.trim();
    if (!q && !loc) {
      setPythonProductResult(null);
      return;
    }
    if (scrollAfter) {
      scrollToCatalog();
    }
    setSearchingPython(true);
    try {
      const isPin = /^\d{6}$/.test(loc);
      const forcedCategory =
        storefrontSection === 'groceries'
          ? GROCERIES_CATEGORY
          : storefrontSection === 'pharmacy'
            ? PHARMACY_CATEGORY
            : storefrontSection === 'food'
              ? FOOD_CATEGORY
              : '';
      const verticalKey =
        storefrontSection === 'groceries'
          ? 'kirana'
          : storefrontSection === 'pharmacy'
            ? 'medicines'
            : storefrontSection === 'food'
              ? 'food'
              : 'marketplace';
      const res = await runPythonSmartSearch({
        query: q,
        mode: 'product',
        vertical: verticalKey,
        category: forcedCategory,
        city: isPin ? '' : loc,
        postalCode: isPin ? loc : '',
      });
      setPythonProductResult(res);
      if (res.resolvedLocation?.hasCoords) {
        setBuyerGeo({
          lat: res.resolvedLocation.lat,
          lng: res.resolvedLocation.lng,
          label:
            res.resolvedLocation.city ||
            res.resolvedLocation.areaName ||
            res.resolvedLocation.postalCode ||
            loc,
          hasCoords: true,
        });
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setSearchingPython(false);
    }
  };

  useEffect(() => {
    void fetchSellerScores()
      .then((scores) => setSellerScores(scores))
      .catch(() => {});
  }, []);

  // Auto-train backend search keywords
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      void logUserTrainingSignal({
        eventType: 'search',
        text: clean,
        category:
          storefrontSection === 'groceries'
            ? GROCERIES_CATEGORY
            : storefrontSection === 'pharmacy'
              ? PHARMACY_CATEGORY
              : storefrontSection === 'food'
                ? FOOD_CATEGORY
                : activeCategory !== 'All'
                  ? activeCategory
                  : undefined,
        userLabel: userProfile?.email || 'shopper',
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [searchQuery, activeCategory, storefrontSection, userProfile?.email]);

  const handleSubmitCustomerSignal = async (e: FormEvent) => {
    e.preventDefault();
    const clean = feedbackText.trim();
    if (clean.length < 3 || submittingFeedback) return;
    setSubmittingFeedback(true);
    try {
      await logUserTrainingSignal({
        eventType: feedbackKind,
        text: clean,
        category:
          storefrontSection === 'groceries'
            ? GROCERIES_CATEGORY
            : storefrontSection === 'pharmacy'
              ? PHARMACY_CATEGORY
              : storefrontSection === 'food'
                ? FOOD_CATEGORY
                : activeCategory !== 'All'
                  ? activeCategory
                  : undefined,
        rating: feedbackKind === 'feedback' ? feedbackRating : undefined,
        userLabel: userProfile?.displayName || userProfile?.email || 'shopper',
      });
      setFeedbackText('');
      setFeedbackSent(true);
      window.setTimeout(() => setFeedbackSent(false), 4000);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.productId)), [wishlist]);

  // ONLY available active products in SQL database (status === 'active' and stock > 0), zero dummy/simulated stock
  const databaseAvailableProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.stock > 0),
    [products]
  );

  // Scoped cleanly to the selected top-bar screen: Marketplace (All Others), Groceries & Kirana, or Health & Pharmacy
  const sectionProducts = useMemo(
    () =>
      databaseAvailableProducts.filter((p) =>
        matchesStorefrontSection(normalizeCategory(p.category), storefrontSection)
      ),
    [databaseAvailableProducts, storefrontSection]
  );

  // Separate category counts for the Marketplace departments (excluding Groceries, Health & Food)
  const marketplaceTiles = useMemo(
    () =>
      CATEGORY_TILES.filter(
        (tile) =>
          tile.id !== GROCERIES_CATEGORY &&
          tile.id !== PHARMACY_CATEGORY &&
          tile.id !== FOOD_CATEGORY
      ),
    []
  );

  const productSuggestions = useMemo(
    () => buildProductSuggestionPools(sectionProducts, [], activeCategory),
    [sectionProducts, activeCategory]
  );

  const locationSuggestions = useMemo<SuggestionOption[]>(() => {
    const items: SuggestionOption[] = [];
    if (userProfile?.city) items.push({ value: userProfile.city, meta: 'Your City' });
    if (userProfile?.postalCode) items.push({ value: userProfile.postalCode, meta: 'Your PIN' });
    for (const c of MAJOR_INDIAN_CITIES) {
      if (c.toLowerCase() !== (userProfile?.city || '').toLowerCase()) {
        items.push({ value: c, group: 'City' });
      }
    }
    return items;
  }, [userProfile?.city, userProfile?.postalCode]);

  const { categoryStats, categoryThumbnails } = useMemo(() => {
    const stats: Partial<Record<ProductCategory, number>> = {};
    const thumbs: Partial<Record<ProductCategory, { imageUrl: string; fallbackUrl: string }>> = {};
    for (const tile of marketplaceTiles) {
      stats[tile.id] = 0;
      thumbs[tile.id] = {
        imageUrl: tile.thumbnailUrl,
        fallbackUrl: tile.thumbnailFallbackUrl,
      };
    }
    for (const p of sectionProducts) {
      const normalized = normalizeCategory(p.category);
      const nextCount = (stats[normalized] || 0) + 1;
      stats[normalized] = nextCount;
      if (p.imageUrl && nextCount === 1) {
        thumbs[normalized] = {
          imageUrl: p.imageUrl,
          fallbackUrl: thumbs[normalized]?.fallbackUrl || p.imageUrl,
        };
      }
    }
    return { categoryStats: stats, categoryThumbnails: thumbs };
  }, [marketplaceTiles, sectionProducts]);

  const nearbySellerDistanceMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (pythonProductResult?.nearbyVendorMatches) {
      for (const m of pythonProductResult.nearbyVendorMatches) {
        map[m.vendorId] = m.distanceKm;
      }
    }
    return map;
  }, [pythonProductResult]);

  const isGlobalSearchActive = searchQuery.trim().length > 0;
  const isHyperlocalSection =
    storefrontSection === 'groceries' ||
    storefrontSection === 'food' ||
    storefrontSection === 'pharmacy';
  const HYPERLOCAL_MAX_RADIUS_KM = 20;
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState<3 | 5 | 10 | 20>(10);

  useEffect(() => {
    if (skipNextSearchLocGeocodeRef.current) {
      skipNextSearchLocGeocodeRef.current = false;
      return;
    }
    const cleanLoc = searchLocation.trim();
    if (!cleanLoc && !isHyperlocalSection) {
      return;
    }
    if ((!cleanLoc && buyerGeo.hasCoords) || buyerGeo.fromGps) return;
    let active = true;
    const isPin = /^\d{6}$/.test(cleanLoc);
    const timer = window.setTimeout(() => {
      void detectLocationSmart({
        city: isPin ? '' : cleanLoc || userProfile?.city || 'Bengaluru',
        postalCode: isPin ? cleanLoc : userProfile?.postalCode || '',
      })
        .then((loc) => {
          if (active && (Math.abs(loc.lat) > 0.001 || Math.abs(loc.lng) > 0.001)) {
            setBuyerGeo({
              lat: loc.lat,
              lng: loc.lng,
              label: loc.city || loc.postalCode || cleanLoc || 'Pinned',
              city: loc.city || (!isPin ? cleanLoc : ''),
              postalCode: loc.postalCode || (isPin ? cleanLoc : ''),
              hasCoords: true,
            });
          }
        })
        .catch(() => {});
    }, cleanLoc ? 280 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isHyperlocalSection, searchLocation, userProfile?.city, userProfile?.postalCode]);

  const liveSellerDistanceMap = useMemo(() => {
    const map: Record<string, number> = { ...nearbySellerDistanceMap };
    if (buyerGeo.hasCoords) {
      for (const v of onlineSellers) {
        if (Math.abs(v.lat) > 0.001 || Math.abs(v.lng) > 0.001) {
          map[v.vendorId] = haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng);
        }
      }
    }
    return map;
  }, [buyerGeo.hasCoords, buyerGeo.lat, buyerGeo.lng, onlineSellers, nearbySellerDistanceMap]);

  // Separate Seller Directory strictly scoped to the active vertical (Kirana, Food, Medicines, or Others)
  const sectionSellers = useMemo(() => {
    const byId: Record<
      string,
      {
        sellerId: string;
        storeName: string;
        city: string;
        areaName: string;
        itemCount: number;
        distanceKm?: number;
        score?: SellerScoreSummary;
      }
    > = {};

    const geoBySellerId: Record<string, VendorLocationProfile> = {};
    for (const v of onlineSellers) {
      geoBySellerId[v.vendorId] = v;
    }

    for (const p of sectionProducts) {
      const geo = geoBySellerId[p.sellerId];
      if (!byId[p.sellerId]) {
        const dist =
          buyerGeo.hasCoords && geo && (Math.abs(geo.lat) > 0.001 || Math.abs(geo.lng) > 0.001)
            ? haversineKm(buyerGeo.lat, buyerGeo.lng, geo.lat, geo.lng)
            : nearbySellerDistanceMap[p.sellerId];
        byId[p.sellerId] = {
          sellerId: p.sellerId,
          storeName: p.storeName || geo?.businessName || 'D-Zone Seller',
          city: geo?.city || '',
          areaName: geo?.areaName || '',
          itemCount: 0,
          distanceKm: dist,
          score: sellerScores[p.sellerId],
        };
      }
      byId[p.sellerId].itemCount += 1;
    }

    const qSeller = sellerSearchQuery.trim().toLowerCase();
    return Object.values(byId)
      .filter((s) => {
        if (isHyperlocalSection && buyerGeo.hasCoords && typeof s.distanceKm === 'number' && s.distanceKm > nearbyRadiusKm) {
          return false;
        }
        if (!qSeller) return true;
        return `${s.storeName} ${s.city} ${s.areaName}`.toLowerCase().includes(qSeller);
      })
      .sort((a, b) => {
        if (typeof a.distanceKm === 'number' && typeof b.distanceKm === 'number') {
          return a.distanceKm - b.distanceKm;
        }
        return b.itemCount - a.itemCount;
      });
  }, [sectionProducts, onlineSellers, buyerGeo, nearbySellerDistanceMap, sellerScores, sellerSearchQuery, isHyperlocalSection, nearbyRadiusKm]);

  const activeCustomerLoc = useMemo(() => {
    const resolved = resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
    return {
      city: resolved.buyerCity,
      postalCode: resolved.buyerPostalCode,
      lat: buyerGeo.lat,
      lng: buyerGeo.lng,
      hasCoords: buyerGeo.hasCoords,
    };
  }, [searchLocation, buyerGeo, userProfile]);

  const productDeliveryMap = useMemo(() => {
    const map: Record<string, ReturnType<typeof classifyProductDeliveryTab>> = {};
    for (const p of sectionProducts) {
      map[p.productId] = classifyProductDeliveryTab(
        p,
        activeCustomerLoc,
        liveSellerDistanceMap[p.sellerId]
      );
    }
    return map;
  }, [sectionProducts, activeCustomerLoc, liveSellerDistanceMap]);

  const baseFilteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
    const pyMatchedCats = (pythonProductResult?.matchedCategories || []).map((m) => m.category);
    const pyKeywords = pythonProductResult?.extractedKeywords || [];
    const pyMaxPrice = pythonProductResult?.detectedMaxPrice ?? null;

    const list = sectionProducts.filter((p) => {
      if (selectedSellerFilterId && p.sellerId !== selectedSellerFilterId) return false;
      if (isHyperlocalSection && buyerGeo.hasCoords) {
        const distKm = liveSellerDistanceMap[p.sellerId];
        if (typeof distKm === 'number' && distKm > nearbyRadiusKm) {
          return false;
        }
      }
      const normalized = normalizeCategory(p.category);
      if (storefrontSection === 'marketplace' && !q && activeCategory !== 'All' && normalized !== activeCategory) {
        return false;
      }
      if (pyMaxPrice !== null && p.price > pyMaxPrice) return false;

      if (dealFilter === 'sameday') {
        if (!getDeliveryPromise(normalized, p.attributes?.prepTimeMins).isSameDay) return false;
      }
      if (dealFilter === 'under199' && p.price > 199) return false;
      if (dealFilter === 'under499' && p.price > 499) return false;
      if (dealFilter === 'range500_1999' && (p.price < 500 || p.price > 1999)) return false;
      if (dealFilter === 'deals20' && getDiscountPercent(p.price, p.mrp) < 20) return false;
      if (dealFilter === 'fast30') {
        if (getDeliveryPromise(normalized, p.attributes?.prepTimeMins).sortMinutes > 35) return false;
      }
      if (dealFilter === 'otc') {
        const rx = String(p.attributes?.prescriptionType || 'OTC').toLowerCase();
        if (rx.includes('rx') || rx.includes('prescription required')) return false;
      }
      if (dealFilter === 'rx') {
        const rx = String(p.attributes?.prescriptionType || '').toLowerCase();
        if (!rx.includes('rx') && !rx.includes('prescription')) return false;
      }
      if (dealFilter === 'veg') {
        const dt = String(p.attributes?.dietaryType || p.color || '').toLowerCase();
        if (dt !== 'veg' && !dt.includes('pure veg') && dt !== 'vegan' && !dt.includes('vegetarian')) {
          return false;
        }
      }
      if (storefrontSection === 'food' && foodCuisineFilter !== 'All') {
        const c = String(p.attributes?.cuisine || p.subCategory || '').toLowerCase();
        if (!c.includes(foodCuisineFilter.toLowerCase())) return false;
      }

      if (!q) return true;

      const fullHaystack =
        `${p.title} ${p.brand} ${p.category} ${normalized} ${p.subCategory} ${p.fabric} ${p.description} ${p.storeName} ${getEffectiveStockPincode(p)}`.toLowerCase();
      if (fullHaystack.includes(q)) return true;
      if (qTokens.length > 1 && qTokens.every((tok) => fullHaystack.includes(tok))) return true;

      if (pythonProductResult) {
        const catHit = pyMatchedCats.includes(normalized);
        const kwHit = pyKeywords.some((k) => fullHaystack.includes(k.toLowerCase()));
        return catHit || kwHit;
      }
      return false;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'popular') return b.soldCount - a.soldCount;
      if (sortBy === 'discount-desc') {
        return getDiscountPercent(b.price, b.mrp) - getDiscountPercent(a.price, a.mrp);
      }
      if (sortBy === 'fastest') {
        const diff =
          getDeliveryPromise(a.category, a.attributes?.prepTimeMins).sortMinutes -
          getDeliveryPromise(b.category, b.attributes?.prepTimeMins).sortMinutes;
        if (diff !== 0) return diff;
      }

      if (Object.keys(liveSellerDistanceMap).length > 0) {
        const da = liveSellerDistanceMap[a.sellerId] ?? Number.MAX_SAFE_INTEGER;
        const db = liveSellerDistanceMap[b.sellerId] ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      }
      return 0;
    });
  }, [
    sectionProducts,
    storefrontSection,
    activeCategory,
    searchQuery,
    selectedSellerFilterId,
    sortBy,
    dealFilter,
    foodCuisineFilter,
    pythonProductResult,
    liveSellerDistanceMap,
    nearbyRadiusKm,
    isHyperlocalSection,
    buyerGeo.hasCoords,
  ]);

  const isQuickOnlySection = storefrontSection === 'groceries' || storefrontSection === 'food';
  const effectiveDeliveryTab: DeliverySpeedTab = isQuickOnlySection ? 'quick' : deliverySpeedTab;

  const deliveryTabCounts = useMemo(() => {
    let quick = 0;
    let normal = 0;
    for (const p of baseFilteredProducts) {
      const info = productDeliveryMap[p.productId];
      if (info?.tab === 'quick') quick += 1;
      if (!info?.isQuickOnlyCategory) normal += 1;
    }
    return { quick, normal };
  }, [baseFilteredProducts, productDeliveryMap]);

  const filteredProducts = useMemo(
    () =>
      baseFilteredProducts.filter((p) => {
        const info = productDeliveryMap[p.productId];
        if (effectiveDeliveryTab === 'quick') {
          return (info?.tab || 'normal') === 'quick';
        }
        return !info?.isQuickOnlyCategory;
      }),
    [baseFilteredProducts, productDeliveryMap, effectiveDeliveryTab]
  );

  useEffect(() => {
    setVisibleCount(36);
  }, [
    storefrontSection,
    activeCategory,
    searchQuery,
    selectedSellerFilterId,
    sortBy,
    dealFilter,
    foodCuisineFilter,
    effectiveDeliveryTab,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const activeDepartmentMeta =
    storefrontSection === 'groceries'
      ? getCategoryMeta(GROCERIES_CATEGORY)
      : storefrontSection === 'pharmacy'
        ? getCategoryMeta(PHARMACY_CATEGORY)
        : storefrontSection === 'food'
          ? getCategoryMeta(FOOD_CATEGORY)
          : activeCategory === 'All'
            ? null
            : getCategoryMeta(activeCategory);

  const ActiveDepartmentIcon = activeDepartmentMeta
    ? CATEGORY_ICONS[activeDepartmentMeta.id]
    : LayoutGrid;

  const quickSearchSuggestions = useMemo(() => {
    const terms = Array.from(
      new Set(
        sectionProducts
          .flatMap((p) => [p.brand, p.subCategory])
          .map((s) => (s || '').trim())
          .filter((s) => s.length >= 2)
      )
    );
    return terms.slice(0, 8);
  }, [sectionProducts]);

  const categoryMinPrices = useMemo(() => {
    const mins: Partial<Record<ProductCategory, number>> = {};
    for (const p of sectionProducts) {
      const cat = normalizeCategory(p.category);
      if (mins[cat] === undefined || p.price < (mins[cat] as number)) {
        mins[cat] = p.price;
      }
    }
    return mins;
  }, [sectionProducts]);

  const theme = useMemo(() => {
    if (storefrontSection === 'groceries') {
      return {
        topBarBg: '#052B20',
        activeTabBg: '#D1FAE5',
        activeTabText: '#047857',
        canvasGradient:
          'linear-gradient(180deg, #D1FAE5 0%, #E7FBF1 48%, #F4FAF7 86%, #FAF9F7 100%)',
        accentHex: '#047857',
        accentDarkHex: '#065F46',
        accentSoftBg: '#ECFDF5',
        accentBorder: '#A7F3D0',
        cardFooterBg: '#FFF8E1',
      };
    }
    if (storefrontSection === 'pharmacy') {
      return {
        topBarBg: '#3A0A17',
        activeTabBg: '#FFE0E6',
        activeTabText: '#9E1B32',
        canvasGradient:
          'linear-gradient(180deg, #FFE0E6 0%, #FFEDF1 48%, #FAF4F5 86%, #FAF9F7 100%)',
        accentHex: '#9E1B32',
        accentDarkHex: '#7D1427',
        accentSoftBg: '#FFF1F2',
        accentBorder: '#FECDD3',
        cardFooterBg: '#FFF5E8',
      };
    }
    if (storefrontSection === 'food') {
      return {
        topBarBg: '#431407',
        activeTabBg: '#FDE1C8',
        activeTabText: '#C2410C',
        canvasGradient:
          'linear-gradient(180deg, #FDE1C8 0%, #FFEFE0 48%, #FDF6EE 86%, #FAF9F7 100%)',
        accentHex: '#C2410C',
        accentDarkHex: '#9A3412',
        accentSoftBg: '#FFF7ED',
        accentBorder: '#FED7AA',
        cardFooterBg: '#FFFBEB',
      };
    }
    // Marketplace: D-Zone signature Crimson-Blush + Warm Champagne Gold
    return {
      topBarBg: '#241016',
      activeTabBg: '#F6D8E0',
      activeTabText: '#9E1B32',
      canvasGradient:
        'linear-gradient(180deg, #F6D8E0 0%, #F9E7EC 40%, #FBF1E8 78%, #FAF9F7 100%)',
      accentHex: '#9E1B32',
      accentDarkHex: '#7A1226',
      accentSoftBg: '#FFF1F2',
      accentBorder: '#F2C6CF',
      cardFooterBg: '#FFF6E5',
    };
  }, [storefrontSection]);

  const primaryCoupon = storeCoupons[0] || {
    code: 'DZONE50',
    title: 'Flat ₹50 OFF',
    description: 'On orders above ₹399',
  };
  const secondaryCoupon = storeCoupons[1] || null;

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard optional in insecure contexts
    }
    setCopiedCouponCode(code);
    window.setTimeout(() => setCopiedCouponCode(null), 2200);
  };

  const activeBuyerDisplayLabel = useMemo(() => {
    const area = buyerGeo.areaName?.trim();
    const pin = activeCustomerLoc.postalCode?.trim();
    const city = activeCustomerLoc.city?.trim();
    if (area && city && area.toLowerCase() !== city.toLowerCase()) {
      return pin ? `${area}, ${city} · ${pin}` : `${area}, ${city}`;
    }
    if (city && pin) return `${city} · ${pin}`;
    if (pin) return `PIN ${pin}`;
    if (city) return city;
    return 'Set delivery location';
  }, [buyerGeo.areaName, activeCustomerLoc.city, activeCustomerLoc.postalCode]);

  const activeBuyerSubline = useMemo(() => {
    const accTag =
      buyerGeo.fromGps && typeof buyerGeo.accuracyMeters === 'number' && buyerGeo.accuracyMeters > 0
        ? ` · ±${Math.round(buyerGeo.accuracyMeters)}m`
        : '';
    if (buyerGeo.fromGps && buyerGeo.formattedAddress?.trim()) {
      return `${buyerGeo.formattedAddress.trim()}${accTag}`;
    }
    if (userProfile?.addressLine?.trim()) return userProfile.addressLine.trim();
    if (buyerGeo.fromGps) return `Live GPS locked${accTag} · tap to edit`;
    if (activeCustomerLoc.postalCode || activeCustomerLoc.city) {
      return `Showing Quick stock near ${activeBuyerDisplayLabel}`;
    }
    return 'Tap to enter city or 6-digit PIN code';
  }, [
    buyerGeo.fromGps,
    buyerGeo.accuracyMeters,
    buyerGeo.formattedAddress,
    userProfile?.addressLine,
    activeCustomerLoc.postalCode,
    activeCustomerLoc.city,
    activeBuyerDisplayLabel,
  ]);

  const profileInitials = useMemo(() => {
    const name = (userProfile?.displayName || '').trim();
    if (!name) return '';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }, [userProfile?.displayName]);

  const walletPoints = userProfile?.loyaltyPoints ?? 50;

  return (
    <main className="bg-[#FAF9F7]">
      {/* Row 1: Dark Top Folder-Tab Bar (Quick Delivery & Normal Delivery; Quick-only for Food & Groceries) */}
      <div style={{ backgroundColor: theme.topBarBg }} className="pt-2.5 sm:pt-3">
        <div
          role="tablist"
          aria-label="Delivery speed tabs"
          className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 flex items-end gap-2 sm:gap-3"
        >
          {/* Quick Delivery Tab */}
          <button
            type="button"
            role="tab"
            aria-selected={effectiveDeliveryTab === 'quick'}
            onClick={() => setDeliverySpeedTab('quick')}
            style={
              effectiveDeliveryTab === 'quick'
                ? { backgroundColor: theme.activeTabBg, color: theme.activeTabText }
                : undefined
            }
            className={`relative flex-1 sm:flex-initial sm:min-w-[210px] inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-tight transition-all cursor-pointer ${
              effectiveDeliveryTab === 'quick'
                ? 'h-[48px] px-4 sm:px-6 rounded-t-2xl text-sm sm:text-base shadow-none'
                : 'h-[40px] mb-1.5 px-3.5 sm:px-5 rounded-xl bg-white/92 hover:bg-white text-[#171514] text-xs sm:text-sm shadow-xs'
            }`}
          >
            <Zap className="w-4 h-4 fill-current shrink-0" />
            <span className="truncate">Quick Delivery</span>
            <span
              className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                effectiveDeliveryTab === 'quick'
                  ? 'bg-white/85 text-[#171514]'
                  : 'bg-[#171514]/10 text-[#171514]'
              }`}
            >
              {deliveryTabCounts.quick}
            </span>
          </button>

          {/* Normal Delivery Tab (hidden for Quick-only Food & Groceries sections) */}
          {isQuickOnlySection ? (
            <div className="mb-1.5 h-[40px] px-3.5 sm:px-4 rounded-xl bg-white/15 border border-white/25 text-white/90 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
              <Zap className="w-3.5 h-3.5 text-[#FDE68A]" />
              <span>
                {storefrontSection === 'food'
                  ? 'Food · Quick delivery only'
                  : 'Groceries · Quick delivery only'}
              </span>
            </div>
          ) : (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveDeliveryTab === 'normal'}
              onClick={() => setDeliverySpeedTab('normal')}
              style={
                effectiveDeliveryTab === 'normal'
                  ? { backgroundColor: theme.activeTabBg, color: theme.activeTabText }
                  : undefined
              }
              className={`relative flex-1 sm:flex-initial sm:min-w-[210px] inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-tight transition-all cursor-pointer ${
                effectiveDeliveryTab === 'normal'
                  ? 'h-[48px] px-4 sm:px-6 rounded-t-2xl text-sm sm:text-base shadow-none'
                  : 'h-[40px] mb-1.5 px-3.5 sm:px-5 rounded-xl bg-white/92 hover:bg-white text-[#171514] text-xs sm:text-sm shadow-xs'
              }`}
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span className="truncate">Normal Delivery</span>
              <span
                className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                  effectiveDeliveryTab === 'normal'
                    ? 'bg-white/85 text-[#171514]'
                    : 'bg-[#171514]/10 text-[#171514]'
                }`}
              >
                {deliveryTabCounts.normal}
              </span>
            </button>
          )}

          {/* Right desktop hint on dark bar */}
          <div className="hidden md:flex ml-auto mb-2.5 items-center gap-2 text-[11px] font-medium text-white/80">
            <MapPin className="w-3.5 h-3.5 text-[#E8D5B0]" />
            <span>
              {isQuickOnlySection
                ? 'Food & Groceries are available in Quick delivery only'
                : effectiveDeliveryTab === 'quick'
                  ? 'Quick delivery available for stock near you'
                  : 'Normal delivery only available for distant stock'}
            </span>
          </div>
        </div>
      </div>

      {/* Seamless Colorful D-Zone Gradient Canvas: Location + Wallet + Profile → Search → Categories → Coupon Bento → Showcase */}
      <div style={{ background: theme.canvasGradient }} className="pb-6 sm:pb-8">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-3.5 sm:pt-4 space-y-3.5 sm:space-y-4">
          {/* Row 2: User Location Details + Floating Wallet & Profile Icons */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setEditingLocation((v) => !v)}
                className="min-w-0 flex-1 text-left group cursor-pointer"
                title="Change delivery location or PIN code"
              >
                <span className="block text-[11px] font-medium text-[#4A453F]/85 leading-tight">
                  {buyerGeo.fromGps ? 'Delivering via GPS to' : 'Delivery to'}
                </span>
                <span className="flex items-center gap-1 mt-0.5">
                  <span className="text-lg sm:text-xl font-extrabold text-[#171514] group-hover:text-[#9E1B32] transition-colors truncate tracking-[-0.015em]">
                    {activeBuyerDisplayLabel}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#171514] shrink-0 transition-transform ${
                      editingLocation ? 'rotate-180' : ''
                    }`}
                  />
                </span>
                <span className="block text-[11px] sm:text-xs text-[#4A453F]/90 truncate mt-0.5">
                  {activeBuyerSubline}
                </span>
              </button>

              <div className="flex items-center gap-2.5 shrink-0">
                {/* Floating Wallet Bubble with overlapping ₹ pill */}
                <button
                  type="button"
                  onClick={onOpenAccount}
                  aria-label="Open D-Zone Wallet"
                  title={`D-Zone Wallet: ${walletPoints} pts (${formatINR(walletPoints)})`}
                  className="relative w-11 h-11 rounded-full bg-white shadow-md hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
                >
                  <Wallet className="w-5 h-5" style={{ color: theme.accentHex }} />
                  <span
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[9px] font-mono font-bold tabular-nums shadow-xs border whitespace-nowrap"
                    style={{
                      backgroundColor: '#FFFBEB',
                      borderColor: '#FCD34D',
                      color: '#92400E',
                    }}
                  >
                    {formatINR(walletPoints)}
                  </span>
                </button>

                {/* Floating Profile Avatar Icon */}
                <button
                  type="button"
                  onClick={() => (onOpenProfile ? onOpenProfile() : onOpenAccount())}
                  aria-label={isSignedIn ? 'Edit user profile' : 'Sign in to profile'}
                  title={isSignedIn ? 'Edit Profile & Address' : 'Sign In / Profile'}
                  className="w-11 h-11 rounded-full bg-white/95 hover:bg-white shadow-md hover:scale-105 active:scale-95 transition-transform flex items-center justify-center text-xs font-extrabold cursor-pointer border border-white"
                  style={{ color: theme.accentHex }}
                >
                  {isSignedIn && profileInitials ? (
                    <span>{profileInitials}</span>
                  ) : (
                    <UserIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {editingLocation && (
              <div className="rounded-2xl bg-white/95 backdrop-blur-sm shadow-md border border-white p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <AutocompleteInput
                  wrapperClassName="flex-1"
                  value={searchLocation}
                  onChange={(val) => {
                    setSearchLocation(val);
                    if (buyerGeo.fromGps) {
                      setBuyerGeo((prev) => ({ ...prev, fromGps: false }));
                    }
                  }}
                  suggestions={locationSuggestions}
                  maxVisible={8}
                  leftIcon={<MapPin className="w-4 h-4 text-[#9E1B32]" />}
                  placeholder="Enter City or 6-digit PIN (e.g. 560001)"
                  ariaLabel="City or PIN for Quick Delivery"
                  className="w-full min-h-[42px] pl-10 pr-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5DDD2] rounded-xl focus:border-[#171514] focus:bg-white focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pinningGeo}
                    onClick={() => void handleUseBrowserGps()}
                    style={{ backgroundColor: theme.accentHex }}
                    className="flex-1 sm:flex-initial min-h-[42px] px-4 rounded-xl hover:opacity-92 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {pinningGeo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" />
                    )}
                    <span>{pinningGeo ? 'Locating...' : 'Use GPS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingLocation(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#171514] text-white text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Row 3: Full-Pill White Search Bar */}
          <form
            onSubmit={(e) => void handleRunPythonProductSearch(e, true)}
            className="relative flex items-center bg-white rounded-full shadow-sm border border-white/90 pr-1.5"
          >
            <AutocompleteInput
              wrapperClassName="flex-1"
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                if (!val.trim()) setPythonProductResult(null);
              }}
              onSelectOption={(opt) => {
                if (opt.group === 'Category' && storefrontSection === 'marketplace') {
                  setSearchQuery('');
                  setPythonProductResult(null);
                  onCategoryChange(opt.value as ProductCategory);
                } else {
                  setSearchQuery(opt.value);
                }
                scrollToCatalog();
              }}
              suggestions={productSuggestions.universalSearch}
              maxVisible={12}
              leftIcon={<Search className="w-5 h-5 text-[#171514]/80" />}
              rightSlot={
                searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setPythonProductResult(null);
                    }}
                    aria-label="Clear search"
                    className="text-[#8A8178] hover:text-[#171514] p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : undefined
              }
              placeholder={
                storefrontSection === 'groceries'
                  ? 'Search for groceries, atta, oil, dairy...'
                  : storefrontSection === 'pharmacy'
                    ? 'Search for medicines, wellness, devices...'
                    : storefrontSection === 'food'
                      ? 'Search for biryani, pizza, dosa, meals...'
                      : 'Search for dresses, headphones, mobiles, PIN...'
              }
              ariaLabel="Search available database products"
              className="w-full min-h-[48px] pl-12 pr-9 py-2.5 text-sm bg-transparent rounded-full focus:outline-none text-[#171514] placeholder:text-[#6A625A]"
            />

            <span className="h-6 w-px bg-[#E5E0D8] mx-1 shrink-0" aria-hidden="true" />
            <button
              type="submit"
              disabled={searchingPython}
              aria-label="Search products"
              title="Search inventory"
              style={{ color: theme.accentHex }}
              className="w-10 h-10 rounded-full hover:bg-[#FAF6F0] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              {searchingPython ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Search className="w-5 h-5" />
              )}
            </button>
          </form>

          {/* Row 4: Icon-Above-Label Category Tabs (with active bottom underline bar) */}
          <div className="flex items-stretch gap-1 sm:gap-2 overflow-x-auto no-scrollbar pt-1 -mx-1 px-1">
            {storefrontSection === 'marketplace' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectTile('All')}
                  className="group relative flex flex-col items-center justify-start gap-1 min-w-[66px] sm:min-w-[78px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                >
                  <LayoutGrid
                    className={`w-5 h-5 sm:w-[22px] sm:h-[22px] transition-colors ${
                      activeCategory === 'All' ? 'text-[#171514] stroke-[2.3]' : 'text-[#3F3A35] stroke-[1.7]'
                    }`}
                  />
                  <span
                    className={`text-[11px] sm:text-xs whitespace-nowrap leading-tight ${
                      activeCategory === 'All' ? 'font-bold text-[#171514]' : 'font-medium text-[#3F3A35]'
                    }`}
                  >
                    All
                  </span>
                  {activeCategory === 'All' && (
                    <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#171514]" />
                  )}
                </button>
                {marketplaceTiles.map((tile) => {
                  const Icon = CATEGORY_ICONS[tile.id];
                  const isActive = activeCategory === tile.id;
                  const shortLabel = tile.shortTitle.split(' ')[0].replace('&', '');
                  return (
                    <button
                      key={`tab-${tile.id}`}
                      type="button"
                      onClick={() => handleSelectTile(tile.id)}
                      className="group relative flex flex-col items-center justify-start gap-1 min-w-[66px] sm:min-w-[82px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                    >
                      <Icon
                        className={`w-5 h-5 sm:w-[22px] sm:h-[22px] transition-colors ${
                          isActive ? 'text-[#171514] stroke-[2.3]' : 'text-[#3F3A35] stroke-[1.7]'
                        }`}
                      />
                      <span
                        className={`text-[11px] sm:text-xs whitespace-nowrap leading-tight ${
                          isActive ? 'font-bold text-[#171514]' : 'font-medium text-[#3F3A35]'
                        }`}
                      >
                        {shortLabel}
                      </span>
                      {isActive && (
                        <span
                          className="absolute bottom-0 inset-x-2 h-[3px] rounded-full"
                          style={{ backgroundColor: theme.accentHex }}
                        />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDealFilter('deals20');
                    scrollToCatalog();
                  }}
                  className="group relative flex flex-col items-center justify-start gap-1 min-w-[66px] sm:min-w-[78px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                >
                  <TicketPercent
                    className={`w-5 h-5 sm:w-[22px] sm:h-[22px] ${
                      dealFilter === 'deals20' ? 'text-[#9E1B32] stroke-[2.3]' : 'text-[#3F3A35] stroke-[1.7]'
                    }`}
                  />
                  <span
                    className={`text-[11px] sm:text-xs whitespace-nowrap leading-tight ${
                      dealFilter === 'deals20' ? 'font-bold text-[#9E1B32]' : 'font-medium text-[#3F3A35]'
                    }`}
                  >
                    Coupons
                  </span>
                  {dealFilter === 'deals20' && (
                    <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#9E1B32]" />
                  )}
                </button>
              </>
            ) : (
              (
                [
                  { id: 'all' as const, label: 'All', icon: LayoutGrid },
                  ...(storefrontSection === 'groceries'
                    ? [{ id: 'under199' as const, label: 'Under ₹199', icon: Tag }]
                    : []),
                  { id: 'under499' as const, label: 'Under ₹499', icon: Sparkles },
                  ...(storefrontSection === 'food'
                    ? [
                        { id: 'veg' as const, label: 'Pure Veg', icon: UtensilsCrossed },
                        { id: 'fast30' as const, label: '30 Mins', icon: Zap },
                      ]
                    : []),
                  ...(storefrontSection === 'pharmacy'
                    ? [
                        { id: 'otc' as const, label: 'OTC', icon: HeartPulse },
                        { id: 'rx' as const, label: 'Rx Upload', icon: ClipboardList },
                      ]
                    : []),
                  { id: 'deals20' as const, label: 'Coupons', icon: TicketPercent },
                ] as { id: DealFilterKey; label: string; icon: typeof LayoutGrid }[]
              ).map((chip) => {
                const Icon = chip.icon;
                const isActive = dealFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setDealFilter(chip.id);
                      scrollToCatalog();
                    }}
                    className="relative flex flex-col items-center justify-start gap-1 min-w-[70px] sm:min-w-[84px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                  >
                    <Icon
                      className={`w-5 h-5 sm:w-[22px] sm:h-[22px] ${
                        isActive ? 'text-[#171514] stroke-[2.3]' : 'text-[#3F3A35] stroke-[1.7]'
                      }`}
                    />
                    <span
                      className={`text-[11px] sm:text-xs whitespace-nowrap leading-tight ${
                        isActive ? 'font-bold text-[#171514]' : 'font-medium text-[#3F3A35]'
                      }`}
                    >
                      {chip.label}
                    </span>
                    {isActive && (
                      <span
                        className="absolute bottom-0 inset-x-2 h-[3px] rounded-full"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Two-Card Colorful Coupon & Rewards Bento (uses real DB coupons & wallet rewards) */}
          <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            {/* Left Coupon Ticket Card */}
            <button
              type="button"
              onClick={() => handleCopyCoupon(primaryCoupon.code)}
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-3.5 py-3.5 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
              title="Tap to copy coupon code"
            >
              <div
                style={{ backgroundColor: theme.accentHex }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border-2 border-dashed border-white/60 text-white shadow-xs"
              >
                <span className="text-[9px] font-bold uppercase tracking-wider leading-none text-left opacity-90">
                  Coupon
                  <br />
                  Code
                </span>
                <span className="h-5 w-px bg-white/40" />
                <span className="font-mono text-sm sm:text-base font-extrabold tracking-wide">
                  {primaryCoupon.code}
                </span>
                {copiedCouponCode === primaryCoupon.code ? (
                  <Check className="w-3.5 h-3.5 text-[#FEF08A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 opacity-80 group-hover:opacity-100" />
                )}
              </div>
              <p className="mt-2 text-xs sm:text-sm font-extrabold text-[#171514]">
                {copiedCouponCode === primaryCoupon.code
                  ? `Copied ${primaryCoupon.code}! Apply in Bag`
                  : primaryCoupon.title}
              </p>
              <p className="text-[11px] text-[#6A625A] truncate max-w-full">
                {primaryCoupon.description || 'Apply coupon code during checkout'}
              </p>
            </button>

            {/* Center floating "+" badge between cards */}
            <span
              aria-hidden="true"
              style={{ backgroundColor: theme.accentHex }}
              className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full text-white items-center justify-center shadow-md ring-2 ring-white"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
            </span>

            {/* Right Rewards & Extra Offer Card */}
            <button
              type="button"
              onClick={() =>
                secondaryCoupon ? handleCopyCoupon(secondaryCoupon.code) : onOpenAccount()
              }
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-3.5 py-3.5 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-base sm:text-lg font-extrabold leading-none">
                <Flame className="w-4 h-4" style={{ color: theme.accentHex }} />
                <span style={{ color: theme.accentHex }}>
                  {secondaryCoupon ? secondaryCoupon.title : '+2% REWARDS'}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {secondaryCoupon ? (
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold border"
                    style={{
                      backgroundColor: theme.accentSoftBg,
                      borderColor: theme.accentBorder,
                      color: theme.accentHex,
                    }}
                  >
                    {copiedCouponCode === secondaryCoupon.code
                      ? `Copied ${secondaryCoupon.code}`
                      : `Use ${secondaryCoupon.code}`}
                  </span>
                ) : (
                  <span
                    className="px-2 py-0.5 rounded-md text-[11px] font-bold border"
                    style={{
                      backgroundColor: '#FFFBEB',
                      borderColor: '#FDE68A',
                      color: '#92400E',
                    }}
                  >
                    Wallet: {formatINR(walletPoints)}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]">
                  {deliveryTabCounts.quick} Quick Near You
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#6A625A] truncate max-w-full">
                {secondaryCoupon
                  ? secondaryCoupon.description || 'Tap to copy & redeem at checkout'
                  : 'Earn D-Zone Reward Points on every order'}
              </p>
            </button>
          </div>

          {/* Quick Popular Search Pills */}
          {quickSearchSuggestions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[11px] font-semibold text-[#4A453F] shrink-0 mr-0.5">
                Trending:
              </span>
              {quickSearchSuggestions.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setSearchQuery(term);
                    scrollToCatalog();
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer shadow-xs ${
                    searchQuery.toLowerCase() === term.toLowerCase()
                      ? 'bg-[#171514] text-white'
                      : 'bg-white/90 text-[#171514] hover:bg-white'
                  }`}
                >
                  {term}
                </button>
              ))}
            </div>
          )}

          {/* Colorful Pastel-Bottom Showcase Category Grid (Marketplace screen) */}
          {storefrontSection === 'marketplace' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5 pt-1">
              {marketplaceTiles.map((tile, idx) => (
                <BubblyCategoryTile
                  key={tile.id}
                  tile={tile}
                  icon={CATEGORY_ICONS[tile.id]}
                  thumbnailUrl={categoryThumbnails[tile.id]?.imageUrl || tile.thumbnailUrl}
                  thumbnailFallbackUrl={
                    categoryThumbnails[tile.id]?.fallbackUrl || tile.thumbnailFallbackUrl
                  }
                  isSelected={activeCategory === tile.id}
                  inStockCount={categoryStats[tile.id] ?? 0}
                  minPrice={categoryMinPrices[tile.id]}
                  index={idx}
                  onSelect={() => handleSelectTile(tile.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Dedicated Assisted Upload Strip (ONLY on Groceries & Kirana OR Health & Pharmacy) */}
      {(storefrontSection === 'groceries' || storefrontSection === 'pharmacy') && (
        <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-8">
          <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-xl bg-[#FAF6F0] border border-[#E7E3DC] flex items-center justify-center text-[#9E1B32]">
                <Paperclip className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9E1B32] flex items-center gap-1.5">
                  <PhoneCall className="w-3 h-3 shrink-0" />
                  <span>
                    {storefrontSection === 'pharmacy'
                      ? 'Health & Pharmacy Assisted Desk'
                      : 'Groceries & Kirana Assisted Desk'}
                  </span>
                </p>
                <h3 className="font-editorial text-lg sm:text-xl font-semibold text-[#171514] mt-0.5">
                  {storefrontSection === 'pharmacy'
                    ? 'Have a doctor prescription or medicine list?'
                    : 'Have a handwritten or PDF kirana grocery list?'}
                </h3>
                <p className="text-xs text-[#6A625A] mt-0.5 leading-relaxed">
                  Attach a photo, PDF, or item list. Our specialist desk confirms live store pricing
                  by phone and dispatches your order directly from SQL-backed inventory.
                </p>
              </div>
            </div>

            {storefrontSection === 'pharmacy' ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onOpenAttachmentOrder('medicines')}
                className="gloss-btn min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                <HeartPulse className="w-4 h-4 shrink-0" />
                <span>Upload Medicine Prescription</span>
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onOpenAttachmentOrder('kirana')}
                className="gloss-btn min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                <ShoppingBasket className="w-4 h-4 shrink-0" />
                <span>Upload Kirana Item List</span>
              </motion.button>
            )}
          </div>
        </section>
      )}

      {/* Section 3B: Geoapify Live Nearby Map for Kirana, Food, and Medicines */}
      {(storefrontSection === 'groceries' ||
        storefrontSection === 'food' ||
        storefrontSection === 'pharmacy') && (
        <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="bg-white border border-[#E7E3DC] rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9E1B32]">
                  Geoapify Nearby Store &amp; Rider Map · Within 20 km Radius Only
                </p>
                <p className="text-xs text-[#57524C] mt-0.5">
                  Showing nearest{' '}
                  {storefrontSection === 'groceries'
                    ? 'Kirana Stores'
                    : storefrontSection === 'food'
                      ? 'Food Kitchens'
                      : 'Pharmacies'}{' '}
                  within <strong>{nearbyRadiusKm} km</strong> (20 km max) of{' '}
                  {buyerGeo.label || searchLocation || 'your area'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#6A625A]">Nearby radius:</span>
                  {([3, 5, 10, 20] as const).map((rKm) => (
                    <button
                      key={rKm}
                      type="button"
                      onClick={() => setNearbyRadiusKm(rKm)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono border cursor-pointer transition-colors ${
                        nearbyRadiusKm === rKm
                          ? 'bg-[#171514] border-[#171514] text-white font-semibold'
                          : 'bg-[#FAF9F7] border-[#DCD5CA] text-[#4A453F] hover:border-[#171514]'
                      }`}
                    >
                      ≤ {rKm} km
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {areaFuelQuote && (
                  <span className="px-2.5 py-1 bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-[11px] font-mono">
                    ⛽ {areaFuelQuote.city} Petrol {formatINR(areaFuelQuote.petrolPricePerLitre)}/L · Delivery{' '}
                    {formatINR(areaFuelQuote.rawDeliveryFee)} ({areaFuelQuote.configuredByAdmin ? 'Admin' : 'Suggested'})
                  </span>
                )}
                {buyerGeo.hasCoords && (
                  <span className="px-2.5 py-1 bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-mono">
                    {buyerGeo.fromGps ? 'GPS' : 'Pinned'}: {buyerGeo.label} ({buyerGeo.lat.toFixed(2)}, {buyerGeo.lng.toFixed(2)})
                  </span>
                )}
                <span
                  className={`px-2 py-1 text-[10px] font-semibold border ${
                    gpsPermission === 'granted'
                      ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                      : gpsPermission === 'denied' || gpsPermission === 'insecure'
                        ? 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]'
                        : 'bg-[#FAF9F7] text-[#6A625A] border-[#E7E3DC]'
                  }`}
                >
                  {gpsPermission === 'granted'
                    ? 'Location Allowed'
                    : gpsPermission === 'denied'
                      ? 'Location Blocked'
                      : gpsPermission === 'insecure'
                        ? 'Needs HTTPS/localhost'
                        : 'Click Use My GPS'}
                </span>
                <button
                  type="button"
                  disabled={pinningGeo}
                  onClick={() => void handleUseBrowserGps()}
                  className="min-h-[34px] px-3 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{pinningGeo ? 'Detecting GPS...' : 'Use My GPS'}</span>
                </button>
                {searchLocation.trim() && (
                  <button
                    type="button"
                    disabled={pinningGeo}
                    onClick={async () => {
                      setPinningGeo(true);
                      setGpsErrorMsg('');
                      try {
                        const cleanLoc = searchLocation.trim();
                        const isPin = /^\d{6}$/.test(cleanLoc);
                        const loc = await detectLocationSmart({
                          city: !isPin ? cleanLoc : '',
                          postalCode: isPin ? cleanLoc : '',
                        });
                        setBuyerGeo({
                          lat: loc.lat,
                          lng: loc.lng,
                          label: loc.city || loc.postalCode || cleanLoc || 'Pinned',
                          city: loc.city || (!isPin ? cleanLoc : ''),
                          postalCode: loc.postalCode || (isPin ? cleanLoc : ''),
                          hasCoords: true,
                          fromGps: false,
                        });
                      } catch (err) {
                        setGpsErrorMsg(
                          err instanceof Error ? err.message : 'Unable to geocode location.'
                        );
                      } finally {
                        setPinningGeo(false);
                      }
                    }}
                    className="min-h-[34px] px-3 bg-[#171514] hover:bg-[#3A3531] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pin City</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowVerticalGeoMap((v) => !v)}
                  className="min-h-[34px] px-3 border border-[#DCD5CA] bg-[#FAF9F7] text-xs font-medium text-[#171514] cursor-pointer"
                >
                  {showVerticalGeoMap ? 'Hide Map' : 'Show Map'}
                </button>
              </div>
            </div>

            {gpsErrorMsg && (
              <div className="px-4 sm:px-5 py-2.5 bg-[#FFF1F2] border-b border-[#FECDD3] text-xs text-[#9E1B32] flex flex-wrap items-center justify-between gap-2">
                <span>{gpsErrorMsg}</span>
                <button
                  type="button"
                  onClick={() => setGpsErrorMsg('')}
                  className="font-semibold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {showVerticalGeoMap && (() => {
              const targetCategory =
                storefrontSection === 'groceries'
                  ? GROCERIES_CATEGORY
                  : storefrontSection === 'food'
                    ? FOOD_CATEGORY
                    : PHARMACY_CATEGORY;
              const sectionSellerIds = new Set(sectionProducts.map((p) => p.sellerId));
              const matchedSellers = onlineSellers.filter(
                (v) =>
                  (v.categories.includes(targetCategory) || sectionSellerIds.has(v.vendorId)) &&
                  (Math.abs(v.lat) > 0.001 || Math.abs(v.lng) > 0.001) &&
                  (!buyerGeo.hasCoords ||
                    haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng) <= nearbyRadiusKm)
              );
              const fallbackMarkers = matchedSellers;
              return (
                <GeoapifyMap
                  centerLat={buyerGeo.lat}
                  centerLng={buyerGeo.lng}
                  hasBuyerCoords={buyerGeo.hasCoords}
                  buyerLabel={buyerGeo.label}
                  selectedMarkerId={selectedMapSellerId}
                  heightClassName="h-[260px] sm:h-[310px]"
                  markers={fallbackMarkers.map((v) => ({
                    id: v.vendorId,
                    label: v.businessName,
                    subtitle: `${v.areaName || v.city}`,
                    lat: v.lat,
                    lng: v.lng,
                    distanceKm: buyerGeo.hasCoords
                      ? haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng)
                      : undefined,
                    accentColor:
                      storefrontSection === 'groceries'
                        ? '#047857'
                        : storefrontSection === 'food'
                          ? '#EA580C'
                          : '#9E1B32',
                  }))}
                  onSelectMarker={(m) => {
                    setSelectedMapSellerId(m.id);
                    setSelectedSellerFilterId((prev) => (prev === m.id ? null : m.id));
                    scrollToCatalog();
                  }}
                />
              );
            })()}
          </div>
        </section>
      )}

      {/* Section 3C: Separate Seller / Store Search Directory Scoped to Current Vertical */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9E1B32]">
                {storefrontSection === 'groceries'
                  ? 'Kirana Stores Directory (KRN-)'
                  : storefrontSection === 'food'
                    ? 'Restaurants & Cloud Kitchens (FOD-)'
                    : storefrontSection === 'pharmacy'
                      ? 'Verified Pharmacies Directory (MED-)'
                      : 'Marketplace Sellers Directory (MKT-)'}
              </p>
              <h3 className="text-base sm:text-lg font-semibold text-[#171514]">
                {storefrontSection === 'groceries'
                  ? 'Search Nearby Kirana Stores (20 km Radius Only)'
                  : storefrontSection === 'food'
                    ? 'Search Restaurants & Food Partners (20 km Radius Only)'
                    : storefrontSection === 'pharmacy'
                      ? 'Search Pharmacies & Medical Stores (20 km Radius Only)'
                      : 'Search Marketplace Sellers'}
              </h3>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-[#8A8178] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={sellerSearchQuery}
                  onChange={(e) => setSellerSearchQuery(e.target.value)}
                  placeholder={
                    storefrontSection === 'groceries'
                      ? 'Search kirana store or city...'
                      : storefrontSection === 'food'
                        ? 'Search restaurant or area...'
                        : storefrontSection === 'pharmacy'
                          ? 'Search pharmacy or city...'
                          : 'Search seller or city...'
                  }
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-[#FAF9F7] border border-[#DCD5CA] rounded-xl focus:border-[#171514] focus:outline-none"
                />
              </div>
              {selectedSellerFilterId && (
                <button
                  type="button"
                  onClick={() => setSelectedSellerFilterId(null)}
                  className="min-h-[38px] px-3 bg-[#171514] text-white text-xs font-medium rounded-xl whitespace-nowrap cursor-pointer"
                >
                  All Sellers
                </button>
              )}
            </div>
          </div>

          {sectionSellers.length === 0 ? (
            <p className="text-xs text-[#6A625A]">
              No sellers match "{sellerSearchQuery}" in this vertical.
            </p>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {sectionSellers.map((seller) => {
                const isSelected = selectedSellerFilterId === seller.sellerId;
                return (
                  <button
                    key={seller.sellerId}
                    type="button"
                    onClick={() =>
                      setSelectedSellerFilterId((prev) =>
                        prev === seller.sellerId ? null : seller.sellerId
                      )
                    }
                    className={`shrink-0 min-w-[172px] sm:min-w-[200px] max-w-[236px] text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#171514] bg-[#171514] text-white shadow-xs'
                        : 'border-[#E7E3DC] bg-[#FAF9F7] hover:border-[#171514] text-[#171514]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{seller.storeName}</span>
                      {seller.score && seller.score.totalReviews > 0 && (
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-white border border-[#E7E3DC]'
                          }`}
                        >
                          ★ {seller.score.averageRating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] mt-1 truncate ${
                        isSelected ? 'text-white/80' : 'text-[#6A625A]'
                      }`}
                    >
                      {[seller.areaName, seller.city].filter(Boolean).join(', ') || 'Verified Partner'}
                      {typeof seller.distanceKm === 'number' && seller.distanceKm >= 0
                        ? ` · ${seller.distanceKm.toFixed(1)} km`
                        : ''}
                    </p>
                    <p
                      className={`text-[10px] font-mono mt-1 ${
                        isSelected ? 'text-[#E8D5B0]' : 'text-[#047857]'
                      }`}
                    >
                      {seller.itemCount} {seller.itemCount === 1 ? 'listing' : 'listings'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Live Database Inventory Grid */}
      <section
        id="dzone-catalog"
        className="scroll-mt-16 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 lg:py-11"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6 sm:mb-8 pb-5 border-b border-[#E7E3DC]">
          <div className="flex items-start gap-3.5">
            {activeDepartmentMeta && (
              <div className="relative w-12 h-12 shrink-0 rounded-xl bg-white border border-[#E7E3DC] p-1.5 shadow-xs overflow-hidden flex items-center justify-center">
                <span
                  className={`w-full h-full rounded-lg flex items-center justify-center bg-gradient-to-br ${activeDepartmentMeta.orbGradient} text-white`}
                >
                  <ActiveDepartmentIcon className="w-5 h-5 stroke-[2]" />
                </span>
              </div>
            )}
            <div>
              <p className="text-xs font-medium text-[#6A625A] mb-1">
                {isGlobalSearchActive
                  ? `${effectiveDeliveryTab === 'quick' ? 'Quick Delivery' : 'Normal Delivery'} · ${filteredProducts.length} matching in-stock items`
                  : `${effectiveDeliveryTab === 'quick' ? 'Quick Delivery' : 'Normal Delivery'} · ${filteredProducts.length} live stocked item${filteredProducts.length === 1 ? '' : 's'}`}
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#171514]">
                {isGlobalSearchActive
                  ? `Results for "${searchQuery.trim()}"`
                  : storefrontSection === 'groceries'
                    ? 'Groceries & Kirana — Same-Day (15–45 Mins)'
                    : storefrontSection === 'pharmacy'
                      ? 'Health & Pharmacy — Same-Day (1–2 Hrs)'
                      : storefrontSection === 'food'
                        ? 'Food & Dining — Same-Day (20–45 Mins)'
                        : activeDepartmentMeta
                          ? `${activeDepartmentMeta.shortTitle} — ${activeDepartmentMeta.deliveryNote}`
                          : 'Marketplace — Standard Delivery (2–7 Days)'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white border border-[#DCD5CA] text-[#171514] focus:border-[#171514] focus:outline-none cursor-pointer"
            >
              <option value="featured">Sort: Nearest / Latest</option>
              <option value="popular">Sort: Best Sellers</option>
              <option value="discount-desc">Sort: Biggest Discount %</option>
              <option value="fastest">Sort: Fastest Delivery</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onOpenWishlist}
              className="gloss-btn min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm bg-white border border-[#DCD5CA] text-[#171514] hover:border-[#171514] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#9E1B32] shrink-0" />
              <span className="tabular-nums">Wishlist ({wishlist.length})</span>
            </motion.button>
          </div>
        </div>

        {/* Delivery Pincode & Configured Region Availability Bar (Visible Before Opening Any Product) */}
        {(() => {
          const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
            resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
          const globalCheck = evaluateCatalogRegionAvailability(publicRegions, {
            buyerCity: activeBuyerCity,
            buyerPostalCode: activeBuyerPin,
          });
          return (
            <div
              className={`mb-5 p-3.5 border rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                !globalCheck.deliverable
                  ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9E1B32]'
                  : 'bg-[#FAF9F7] border-[#E7E3DC] text-[#171514]'
              }`}
            >
              <div className="space-y-0.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9E1B32]" />
                  <span>
                    {publicRegions?.restrictToConfiguredRegions
                      ? `Currently Delivering Only In: ${globalCheck.allowedPlaceLabel}`
                      : 'Delivery Open Across All Configured Regions'}
                  </span>
                </p>
                <p className="text-[11px] opacity-85">
                  {!globalCheck.deliverable
                    ? `We have not expanded to ${globalCheck.buyerPlaceLabel} yet — orders & bookings are currently accepted only in ${globalCheck.allowedPlaceLabel}.`
                    : activeBuyerPin || activeBuyerCity
                      ? `Showing availability for ${globalCheck.buyerPlaceLabel}. You can browse from anywhere; pincode eligibility is shown directly on each product.`
                      : 'Open from anywhere to browse. Enter your 6-digit PIN code or city to check instant product availability without opening items.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={searchLocation}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchLocation(val);
                    const trimmed = val.trim();
                    if (/^\d{3,6}$/.test(trimmed)) {
                      setBuyerGeo((prev) => ({
                        ...prev,
                        postalCode: trimmed,
                        city: '',
                        label: trimmed,
                        fromGps: false,
                      }));
                    } else if (trimmed.length >= 2) {
                      setBuyerGeo((prev) => ({
                        ...prev,
                        city: trimmed,
                        postalCode: '',
                        label: trimmed,
                        fromGps: false,
                      }));
                    } else {
                      setBuyerGeo((prev) => ({ ...prev, city: '', postalCode: '', fromGps: false }));
                    }
                  }}
                  placeholder="Check PIN (e.g. 533001) or City"
                  className="min-h-[36px] w-48 px-3 bg-white border border-[#DCD5CA] text-xs text-[#171514] rounded-lg focus:border-[#171514] focus:outline-none font-mono"
                />
                <button
                  type="button"
                  disabled={pinningGeo}
                  onClick={() => void handleUseBrowserGps()}
                  className="min-h-[36px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{pinningGeo ? 'Locating...' : 'Use My GPS'}</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* DZone Offers & Monthly Shopping List Bar */}
        {(storeCoupons.length > 0 || isSignedIn) && (
          <div className="mb-5 p-3.5 bg-white border border-[#E7E3DC] rounded-xl space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#9E1B32] text-white">
                  DZone Deals &amp; Rewards
                </span>
                {storeCoupons.slice(0, 3).map((cp) => (
                  <span
                    key={cp.code}
                    className="px-2 py-0.5 text-[10px] bg-[#FAF9F7] border border-[#DCD5CA] text-[#171514] font-mono"
                    title={cp.description}
                  >
                    <strong>{cp.code}</strong> · {cp.title}
                  </span>
                ))}
                <span className="text-[11px] text-[#047857] font-medium">
                  · Earn +2% D-Zone Rewards Pts on every order
                </span>
              </div>

              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => setShowShoppingListPanel((v) => !v)}
                  className="min-h-[32px] px-3 border border-[#171514] bg-[#FAF9F7] hover:bg-[#171514] hover:text-white text-[#171514] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Monthly Shopping List ({shoppingList.length})</span>
                </button>
              )}
            </div>

            {shoppingListNotice && (
              <p className="text-[11px] font-medium text-[#047857]">{shoppingListNotice}</p>
            )}

            {showShoppingListPanel && isSignedIn && (
              <div className="pt-2.5 border-t border-[#EFECE6] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#171514]">
                    Saved Monthly Staples ({shoppingList.length})
                  </p>
                  {shoppingList.length > 0 && (
                    <button
                      type="button"
                      disabled={busyShoppingList}
                      onClick={async () => {
                        setBusyShoppingList(true);
                        try {
                          const res = await addShoppingListAllToCart();
                          setShoppingListNotice(
                            `Added ${res.addedCount} in-stock shopping list item(s) to your Bag!`
                          );
                        } finally {
                          setBusyShoppingList(false);
                        }
                      }}
                      className="min-h-[32px] px-3 bg-[#047857] hover:bg-[#065F46] text-white text-[11px] font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {busyShoppingList ? 'Adding...' : 'Add All In-Stock to Bag'}
                    </button>
                  )}
                </div>
                {shoppingList.length === 0 ? (
                  <p className="text-[11px] text-[#6A625A]">
                    Tap the list icon on any grocery or daily item card to build your recurring monthly basket.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {shoppingList.map((entry) => (
                      <div
                        key={entry.listItemId}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#FAF9F7] border border-[#E7E3DC] rounded-lg text-[11px]"
                      >
                        <span className="font-medium text-[#171514]">{entry.title}</span>
                        <span className="font-mono text-[#6A625A]">({entry.size})</span>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleShoppingListItem({
                              productId: entry.productId,
                              size: entry.size,
                            }).then((res) => setShoppingList(res.items || []))
                          }
                          aria-label={`Remove ${entry.title} from shopping list`}
                          className="text-[#9E1B32] hover:underline font-semibold cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Super-App Quick Filters Strip (Amazon / Flipkart / Meesho / Swiggy / Tata 1mg) */}
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: 'all' as const, label: 'All Stock', icon: Sparkles },
              ...(storefrontSection === 'groceries'
                ? [{ id: 'under199' as const, label: 'Under ₹199 · Daily Basics', icon: Tag }]
                : []),
              { id: 'under499' as const, label: 'Under ₹499 · Value Picks', icon: Tag },
              ...(storefrontSection === 'marketplace'
                ? [{ id: 'range500_1999' as const, label: '₹500 – ₹1,999', icon: Tag }]
                : []),
              { id: 'deals20' as const, label: '20%+ Off · Super Deals', icon: Zap },
              ...(storefrontSection === 'food'
                ? [
                    { id: 'veg' as const, label: 'Pure Veg Only', icon: UtensilsCrossed },
                    { id: 'fast30' as const, label: 'Under 35 Mins Hot', icon: Zap },
                  ]
                : storefrontSection === 'pharmacy'
                  ? [
                      { id: 'otc' as const, label: 'OTC · No Rx Needed', icon: HeartPulse },
                      { id: 'rx' as const, label: 'Rx Medicines', icon: HeartPulse },
                    ]
                  : [{ id: 'sameday' as const, label: 'Same-Day Express', icon: Zap }]),
            ] satisfies Array<{ id: DealFilterKey; label: string; icon: typeof Sparkles }>
          ).map((pill) => {
            const PIcon = pill.icon;
            const active = dealFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setDealFilter(pill.id)}
                className={`min-h-[34px] px-3 py-1.5 rounded-full border font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#171514] border-[#171514] text-white'
                    : 'bg-white border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
              >
                <PIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{pill.label}</span>
              </button>
            );
          })}

          {storefrontSection === 'food' &&
            ['All', 'Biryani', 'North Indian', 'South Indian', 'Pizza', 'Chinese'].map((cui) => (
              <button
                key={cui}
                type="button"
                onClick={() => setFoodCuisineFilter(cui)}
                className={`min-h-[34px] px-3 py-1.5 rounded-full border font-medium transition-colors cursor-pointer ${
                  foodCuisineFilter === cui
                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                    : 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412] hover:border-[#EA580C]'
                }`}
              >
                {cui === 'All' ? 'All Cuisines' : cui}
              </button>
            ))}
        </div>

        {pythonProductResult && (
          <div className="mb-6 p-3.5 bg-white border border-[#E7E3DC] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-[#171514]">
              <span className="font-semibold text-[#9E1B32]">Smart Match:</span>{' '}
              {pythonProductResult.summary}
              {pythonProductResult.nearbyVendorMatches.length > 0 && (
                <span className="text-[#5C564E]">
                  {' '}
                  · {pythonProductResult.nearbyVendorMatches.length} nearby online{' '}
                  {pythonProductResult.nearbyVendorMatches.length === 1 ? 'store' : 'stores'}{' '}
                  prioritized
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setPythonProductResult(null);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1 text-[#6E675F] hover:text-[#171514] font-medium cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        )}

        {/* Database Product Grid or Empty DB State */}
        {loadingProducts ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="bg-white border border-[#EAE5DD] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-square bg-[#EFECE6]" />
                <div className="p-2.5 sm:p-3 space-y-2">
                  <div className="h-2.5 w-16 bg-[#EFECE6] rounded" />
                  <div className="h-3.5 w-4/5 bg-[#EFECE6] rounded" />
                  <div className="h-3 w-1/2 bg-[#EFECE6] rounded" />
                  <div className="h-7 w-full bg-[#EFECE6] rounded-lg mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <motion.div
            key={`empty-${storefrontSection}-${activeCategory}-${searchQuery}`}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="py-14 sm:py-16 text-center bg-white border border-[#E7E3DC] rounded-2xl px-6"
          >
            <div className="flex justify-center mb-4">
              <span
                className={`bubble-icon-orb w-14 h-14 flex items-center justify-center bg-gradient-to-br ${
                  activeDepartmentMeta?.orbGradient || 'from-[#171514] to-[#4A453F]'
                } text-white`}
              >
                <ActiveDepartmentIcon className="w-6 h-6 stroke-[1.85] relative z-10" />
              </span>
            </div>
            <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171514] mb-2">
              {effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0
                ? 'Quick delivery not available for these items'
                : effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0
                  ? 'No Normal Delivery items for this filter'
                  : 'No stock available in database'}
            </h3>
            <p className="text-sm text-[#6A625A] max-w-md mx-auto mb-6 leading-relaxed">
              {effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0
                ? `Normal delivery only available for ${deliveryTabCounts.normal} matching item${deliveryTabCounts.normal === 1 ? '' : 's'} from other pincodes.`
                : effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0
                  ? `Quick delivery available for ${deliveryTabCounts.quick} matching item${deliveryTabCounts.quick === 1 ? '' : 's'} stocked near you.`
                  : searchQuery.trim()
                    ? `No stocked items in the database match "${searchQuery.trim()}".`
                    : storefrontSection === 'groceries'
                      ? 'No Groceries & Kirana items are currently stocked in the database. Verified sellers can add stock under Sale Products, or you can upload a Kirana item list above.'
                      : storefrontSection === 'pharmacy'
                        ? 'No Health & Pharmacy items are currently stocked in the database. Verified pharmacies can add stock under Sale Products, or you can upload your prescription above.'
                        : storefrontSection === 'food'
                          ? 'No Food & Restaurants dishes are currently stocked in the database for this filter. Restaurants can add dishes under Sale Products → Food & Restaurants.'
                          : activeCategory !== 'All'
                            ? `No stocked items in ${activeCategory} are currently stored in the database.`
                            : 'No stocked products are currently stored in the database.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!isQuickOnlySection && effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDeliverySpeedTab('normal')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#171514] text-white hover:bg-[#9E1B32] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  <span>View Normal Delivery ({deliveryTabCounts.normal})</span>
                </motion.button>
              )}
              {effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDeliverySpeedTab('quick')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#047857] text-white hover:bg-[#065F46] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>View Quick Delivery ({deliveryTabCounts.quick})</span>
                </motion.button>
              )}
              {(searchQuery.trim() ||
                dealFilter !== 'all' ||
                foodCuisineFilter !== 'All' ||
                (storefrontSection === 'marketplace' && activeCategory !== 'All')) && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setSearchQuery('');
                    setPythonProductResult(null);
                    setDealFilter('all');
                    setFoodCuisineFilter('All');
                    onCategoryChange('All');
                  }}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-medium bg-[#171514] text-white hover:bg-[#9E1B32] cursor-pointer"
                >
                  Clear Filters ({sectionProducts.length} in DB)
                </motion.button>
              )}
              {storefrontSection === 'groceries' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onOpenAttachmentOrder('kirana')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#047857] text-white hover:bg-[#065F46] cursor-pointer"
                >
                  Upload Kirana Item List
                </motion.button>
              )}
              {storefrontSection === 'pharmacy' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onOpenAttachmentOrder('medicines')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#9E1B32] text-white hover:bg-[#7D1427] cursor-pointer"
                >
                  Upload Medicine Prescription
                </motion.button>
              )}
            </div>
          </motion.div>
        ) : (
          <>
            <div
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3"
            >
                {visibleProducts.map((product) => {
                  const normalizedCat = normalizeCategory(product.category);
                  const discount = getDiscountPercent(product.price, product.mrp);
                  const wishlisted = wishlistIds.has(product.productId);
                  const images = getProductImages(product);
                  const activeIdx =
                    images.length > 0 ? (cardImageIndex[product.productId] ?? 0) % images.length : 0;
                  const activeSrc = images[activeIdx] || product.imageUrl;
                  const sizeStock = getProductSizeStock(product);
                  const fallbackSize = getFirstInStockSize(product);
                  const chosenSize = cardSelectedSize[product.productId] || fallbackSize;
                  const defaultSize = (sizeStock[chosenSize] ?? 0) > 0 ? chosenSize : fallbackSize;
                  const defaultSizeQty = sizeStock[defaultSize] ?? 0;
                  const singleVariant = isSingleVariantProduct(product);
                  const cartMatch = cartItems.find(
                    (c) => c.productId === product.productId && c.size === defaultSize
                  );
                  const cardVerticalKey =
                    storefrontSection === 'groceries'
                      ? 'kirana'
                      : storefrontSection === 'pharmacy'
                        ? 'medicines'
                        : storefrontSection === 'food'
                          ? 'food'
                          : 'marketplace';

                  const stepCardImage = (delta: number) => {
                    if (images.length <= 1) return;
                    setCardImageIndex((prev) => ({
                      ...prev,
                      [product.productId]:
                        ((prev[product.productId] ?? 0) + delta + images.length) % images.length,
                    }));
                  };

                  return (
                    <div key={product.productId} className="h-full">
                      <GlossySurface
                        lift
                        className="group bg-white border border-[#EFE6DA] hover:border-[#9E1B32]/40 shadow-sm hover:shadow-md transition-shadow flex flex-col h-full rounded-xl overflow-hidden"
                      >
                        <div className="relative aspect-square bg-[#FFFBF5] overflow-hidden border-b border-[#F4EBDD]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="block w-full h-full text-left cursor-pointer bg-[#F4F0EA]"
                          >
                            <SmartImage
                              src={activeSrc}
                              alt={product.title}
                              fallbackLabel={product.title}
                              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            />
                          </button>

                          {images.length > 1 && (
                            <>
                              <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-full bg-[#171514]/75 backdrop-blur-md text-white text-[9px] font-mono tabular-nums pointer-events-none">
                                {activeIdx + 1}/{images.length}
                              </span>

                              <button
                                type="button"
                                aria-label="Previous product photo"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  stepCardImage(-1);
                                }}
                                className="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 min-w-[26px] min-h-[26px] rounded-full flex items-center justify-center bg-white/88 hover:bg-[#171514] text-[#171514] hover:text-white backdrop-blur-md transition-all opacity-90 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                aria-label="Next product photo"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  stepCardImage(1);
                                }}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 min-w-[26px] min-h-[26px] rounded-full flex items-center justify-center bg-white/88 hover:bg-[#171514] text-[#171514] hover:text-white backdrop-blur-md transition-all opacity-90 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                            onClick={() => void onToggleWishlist(product)}
                            className={`absolute top-1.5 right-1.5 z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                              wishlisted
                                ? 'bg-[#9E1B32] text-white'
                                : 'bg-white/88 text-[#171514] hover:bg-[#171514] hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
                          </motion.button>

                          {discount > 0 && (
                            <span className="absolute bottom-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded bg-[#171514]/82 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-semibold leading-none">
                              {discount}% OFF
                            </span>
                          )}
                        </div>

                        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-1 text-[10px] text-[#6A625A] mb-1">
                              <span className="uppercase tracking-[0.04em] font-medium truncate inline-flex items-center gap-1 min-w-0">
                                {normalizedCat === FOOD_CATEGORY && (
                                  <span
                                    title={String(product.attributes?.dietaryType || 'Veg')}
                                    className={`inline-flex w-3 h-3 border items-center justify-center shrink-0 ${
                                      String(product.attributes?.dietaryType || 'Veg')
                                        .toLowerCase()
                                        .includes('non')
                                        ? 'border-[#DC2626]'
                                        : 'border-[#16A34A]'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        String(product.attributes?.dietaryType || 'Veg')
                                          .toLowerCase()
                                          .includes('non')
                                          ? 'bg-[#DC2626]'
                                          : 'bg-[#16A34A]'
                                      }`}
                                    />
                                  </span>
                                )}
                                <span className="truncate">
                                  {product.brand}
                                </span>
                              </span>
                              <AnimatedStatusBadge
                                status="verified"
                                label={`${product.stock}`}
                                iconMode="package"
                                className="text-[9px] font-mono tabular-nums shrink-0"
                              />
                            </div>

                            {/* Unified Quick vs Normal Proximity Badge + SLA + Stock Pincode/Region Pill */}
                            {(() => {
                              const sla = getDeliveryPromise(normalizedCat, product.attributes?.prepTimeMins);
                              const itemDistKm = liveSellerDistanceMap[product.sellerId];
                              const effectiveStockPin = getEffectiveStockPincode(product);
                              const deliveryZone = productDeliveryMap[product.productId];
                              const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
                                resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
                              const cardRegion = evaluateCatalogRegionAvailability(publicRegions, {
                                buyerCity: activeBuyerCity,
                                buyerPostalCode: activeBuyerPin,
                                sellerCity: product.sellerCity,
                                sellerPostalCode: effectiveStockPin,
                              });
                              return (
                                <>
                                  <div className="flex flex-wrap items-center gap-1 mb-1">
                                    {deliveryZone && (
                                      <span
                                        className={`px-1.5 py-0.5 text-[9px] font-bold border inline-flex items-center gap-0.5 leading-tight rounded ${
                                          deliveryZone.tab === 'quick'
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#6EE7B7]'
                                            : 'bg-[#F5F2EC] text-[#171514] border-[#DCD5CA]'
                                        }`}
                                      >
                                        {deliveryZone.tab === 'quick' ? (
                                          <Zap className="w-2.5 h-2.5 shrink-0" />
                                        ) : (
                                          <Truck className="w-2.5 h-2.5 shrink-0" />
                                        )}
                                        <span className="truncate">{deliveryZone.tab === 'quick' ? 'Quick' : 'Normal'}</span>
                                      </span>
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 text-[9px] font-semibold border leading-tight rounded ${
                                        normalizedCat === FOOD_CATEGORY
                                          ? 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                                          : normalizedCat === GROCERIES_CATEGORY
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                            : normalizedCat === PHARMACY_CATEGORY
                                              ? 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]'
                                              : 'bg-[#F5F2EC] text-[#4A453F] border-[#E4DDD2]'
                                      }`}
                                    >
                                      {sla.badgeText}
                                    </span>
                                    {isHyperlocalSection && typeof itemDistKm === 'number' && (
                                      <span className="px-1.5 py-0.5 text-[9px] font-mono font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] rounded inline-flex items-center gap-0.5 leading-tight">
                                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                                        {itemDistKm.toFixed(1)} km
                                      </span>
                                    )}
                                    {normalizedCat === PHARMACY_CATEGORY &&
                                      product.attributes?.prescriptionType && (
                                        <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-white text-[#9E1B32] border border-[#FECDD3] rounded leading-tight">
                                          {product.attributes.prescriptionType}
                                        </span>
                                      )}
                                  </div>
                                  {(cardRegion.restricted || product.sellerCity || effectiveStockPin) && (
                                    <div
                                      className={`mb-1 px-1.5 py-0.5 text-[9px] font-medium border rounded flex items-center gap-1 ${
                                        !cardRegion.deliverable
                                          ? 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]'
                                          : cardRegion.hasBuyerLocation
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                            : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                                      }`}
                                      title={cardRegion.badgeText}
                                    >
                                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                                      <span className="truncate">{cardRegion.badgeText}</span>
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              title={product.title}
                              className="text-left text-xs sm:text-[13px] font-semibold text-[#171514] hover:text-[#9E1B32] transition-colors line-clamp-1 leading-snug cursor-pointer"
                            >
                              {product.title}
                            </button>

                            <p className="text-[10px] text-[#6A625A] mt-0.5 leading-snug line-clamp-1">
                              {product.subCategory || normalizedCat} · {product.storeName}
                              {sellerScores[product.sellerId] &&
                                sellerScores[product.sellerId].totalReviews > 0 && (
                                  <span className="text-[#171514] font-mono tabular-nums">
                                    {' '}
                                    · ★ {sellerScores[product.sellerId].averageRating}
                                  </span>
                                )}
                            </p>

                            <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px] sm:text-[10px] font-mono tabular-nums text-[#57524C]">
                              {singleVariant ? (
                                <span className="truncate">
                                  {defaultSize === 'Free Size'
                                    ? `Free Size · ${defaultSizeQty}`
                                    : `Stock: ${defaultSizeQty}`}
                                </span>
                              ) : (
                                product.sizes.slice(0, 4).map((sz) => {
                                  const qty = sizeStock[sz] ?? 0;
                                  const isPicked = sz === defaultSize;
                                  return (
                                    <button
                                      key={`${product.productId}-${sz}`}
                                      type="button"
                                      title={`${sz} (${qty} available)`}
                                      disabled={qty <= 0}
                                      onClick={() =>
                                        setCardSelectedSize((prev) => ({
                                          ...prev,
                                          [product.productId]: sz,
                                        }))
                                      }
                                      className={`px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] leading-none transition-colors cursor-pointer disabled:opacity-45 disabled:line-through disabled:cursor-not-allowed ${
                                        isPicked
                                          ? 'bg-[#171514] border-[#171514] text-white font-semibold'
                                          : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="pt-2 mt-2 border-t border-[#F2EFE9] space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span className="text-[13px] sm:text-sm font-bold text-[#171514] font-mono tabular-nums">
                                  {formatINR(product.price)}
                                </span>
                                {product.mrp > product.price && (
                                  <span className="text-[10px] text-[#8A8178] line-through font-mono tabular-nums truncate">
                                    {formatINR(product.mrp)}
                                  </span>
                                )}
                              </div>
                              {discount > 0 && (
                                <span className="hidden sm:inline text-[10px] font-semibold text-[#047857] tabular-nums shrink-0">
                                  {discount}% off
                                </span>
                              )}
                            </div>

                            {/* Interactive Action Row: Compact -/+ Stepper OR Add + Buy */}
                            <div className="flex items-center gap-1">
                              {cartMatch && onUpdateCartQuantity ? (
                                <div className="flex-1 min-h-[32px] rounded-lg bg-[#171514] text-white flex items-center justify-between px-1">
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity in bag"
                                    disabled={updatingCartId === cartMatch.cartItemId}
                                    onClick={async () => {
                                      setUpdatingCartId(cartMatch.cartItemId);
                                      try {
                                        await onUpdateCartQuantity(
                                          cartMatch.cartItemId,
                                          cartMatch.quantity - 1,
                                          cardVerticalKey
                                        );
                                      } finally {
                                        setUpdatingCartId(null);
                                      }
                                    }}
                                    className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer disabled:opacity-50"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-[11px] font-mono font-semibold tabular-nums">
                                    {updatingCartId === cartMatch.cartItemId
                                      ? '...'
                                      : `${cartMatch.quantity} in Bag`}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Increase quantity in bag"
                                    disabled={
                                      updatingCartId === cartMatch.cartItemId ||
                                      cartMatch.quantity >= Math.min(20, defaultSizeQty)
                                    }
                                    onClick={async () => {
                                      setUpdatingCartId(cartMatch.cartItemId);
                                      try {
                                        await onUpdateCartQuantity(
                                          cartMatch.cartItemId,
                                          cartMatch.quantity + 1,
                                          cardVerticalKey
                                        );
                                      } finally {
                                        setUpdatingCartId(null);
                                      }
                                    }}
                                    className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer disabled:opacity-35"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (() => {
                                const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
                                  resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
                                const ctaRegion = evaluateCatalogRegionAvailability(publicRegions, {
                                  buyerCity: activeBuyerCity,
                                  buyerPostalCode: activeBuyerPin,
                                  sellerCity: product.sellerCity,
                                  sellerPostalCode: getEffectiveStockPincode(product),
                                });
                                const regionBlocked = !ctaRegion.deliverable;
                                return (
                                  <>
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.97 }}
                                      title={regionBlocked ? `Only in ${ctaRegion.allowedPlaceLabel}` : 'Add to Bag'}
                                      disabled={defaultSizeQty <= 0 || regionBlocked || addingId === product.productId}
                                      onClick={async () => {
                                        setAddingId(product.productId);
                                        try {
                                          await onQuickAdd(product, defaultSize);
                                        } finally {
                                          setAddingId(null);
                                        }
                                      }}
                                      className="flex-1 min-w-0 min-h-[32px] rounded-lg px-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1 bg-[#171514] hover:bg-[#9E1B32] text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      <ShoppingBag className="w-3 h-3 shrink-0" />
                                      <span className="truncate">
                                        {addingId === product.productId
                                          ? '...'
                                          : defaultSizeQty <= 0
                                            ? 'Out'
                                            : regionBlocked
                                              ? `${ctaRegion.allowedPlaceLabel}`
                                              : 'Add'}
                                      </span>
                                    </motion.button>

                                    {onBuyNow && (
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.97 }}
                                        title={regionBlocked ? 'Unavailable' : cartMatch ? 'Checkout' : 'Buy Now'}
                                        disabled={defaultSizeQty <= 0 || regionBlocked}
                                        onClick={() => void onBuyNow(product, defaultSize)}
                                        className="min-h-[32px] rounded-lg px-2 text-[11px] font-semibold border border-[#171514] text-[#171514] hover:bg-[#FAF6F0] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                      >
                                        {regionBlocked ? 'N/A' : cartMatch ? 'Pay' : 'Buy'}
                                      </motion.button>
                                    )}

                                    {isSignedIn && (
                                      <button
                                        type="button"
                                        title="Save to Monthly Shopping List"
                                        aria-label="Toggle Monthly Shopping List"
                                        onClick={() =>
                                          void toggleShoppingListItem({
                                            productId: product.productId,
                                            size: defaultSize,
                                            quantity: 1,
                                          })
                                            .then((res) => {
                                              setShoppingList(res.items || []);
                                              setShoppingListNotice(
                                                res.saved
                                                  ? `Saved "${product.title}" to Monthly Shopping List.`
                                                  : `Removed "${product.title}" from Monthly Shopping List.`
                                              );
                                            })
                                            .catch(() => {})
                                        }
                                        className={`min-h-[32px] min-w-[30px] rounded-lg px-1.5 border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                          shoppingList.some((s) => s.productId === product.productId)
                                            ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                                            : 'bg-white border-[#DCD5CA] text-[#57524C] hover:border-[#171514]'
                                        }`}
                                      >
                                        <ClipboardList className="w-3 h-3" />
                                      </button>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </GlossySurface>
                    </div>
                  );
                })}
            </div>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-[#E7E3DC] rounded-2xl px-5 py-4">
              <p className="text-xs text-[#57524C] font-mono tabular-nums">
                Showing <strong className="text-[#171514]">{visibleProducts.length}</strong> of{' '}
                <strong className="text-[#171514]">{filteredProducts.length}</strong> database
                in-stock items
              </p>
              {filteredProducts.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 36)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Load More ({filteredProducts.length - visibleCount} remaining)
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* Section 5: D-Zone Promise */}
      <section className="border-t border-[#E7E3DC] bg-white">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
          {[
            {
              num: '01. Dedicated Storefronts',
              title: 'Separated Marketplace, Kirana & Pharmacy',
              copy: 'Browse Marketplace departments, Groceries & Kirana, and Health & Pharmacy as dedicated screens right from the top bar.',
            },
            {
              num: '02. Live SQL Inventory',
              title: '100% database-verified stock only',
              copy: 'Every item shown is stocked live in the SQL database by verified sellers — zero dummy listings or simulated placeholders.',
            },
            {
              num: '03. Instant & Express Delivery',
              title: 'Animated live tracking & OTP dispatch',
              copy: 'Follow every order from seller packing and rider pickup to doorstep delivery across web and mobile.',
            },
          ].map((block, idx) => (
            <motion.div
              key={block.num}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.34, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              <p className="text-xs font-medium text-[#9E1B32] mb-2">{block.num}</p>
              <h3 className="font-editorial text-2xl font-semibold text-[#171514] mb-2">
                {block.title}
              </h3>
              <p className="text-sm text-[#57524C] leading-relaxed">{block.copy}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Section 6: Customer Feedback */}
      <section className="border-t border-[#E7E3DC] bg-[#FAF9F7]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="bg-white border border-[#E7E3DC] p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#9E1B32]">Improve D-Zone</p>
              <h3 className="font-editorial text-2xl font-semibold text-[#171514] mt-1">
                Share a Product Request or Feedback
              </h3>
              <p className="text-xs sm:text-sm text-[#57524C] mt-1.5 leading-relaxed">
                Looking for an item to be stocked in Groceries, Pharmacy, or Marketplace? Let our
                sellers know directly.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleSubmitCustomerSignal(e)}
              className="lg:col-span-7 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex border border-[#DCD5CA] bg-[#FAF9F7] p-0.5">
                  <button
                    type="button"
                    onClick={() => setFeedbackKind('suggestion')}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      feedbackKind === 'suggestion'
                        ? 'bg-[#171514] text-white'
                        : 'text-[#4A453F] hover:text-[#171514]'
                    }`}
                  >
                    Request Item
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedbackKind('feedback')}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      feedbackKind === 'feedback'
                        ? 'bg-[#171514] text-white'
                        : 'text-[#4A453F] hover:text-[#171514]'
                    }`}
                  >
                    Experience Feedback
                  </button>
                </div>

                {feedbackKind === 'feedback' && (
                  <div className="flex items-center gap-1 text-xs text-[#4A453F]">
                    <span>Rating:</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setFeedbackRating(n)}
                        className={`w-7 h-7 border text-xs font-mono tabular-nums cursor-pointer ${
                          feedbackRating === n
                            ? 'bg-[#9E1B32] text-white border-[#9E1B32]'
                            : 'bg-white text-[#4A453F] border-[#DCD5CA]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={400}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Request a product or share feedback..."
                  className="flex-1 min-h-[42px] px-3.5 border border-[#DCD5CA] text-sm text-[#171514] focus:outline-none focus:border-[#171514]"
                />
                <button
                  type="submit"
                  disabled={submittingFeedback || feedbackText.trim().length < 3}
                  className="gloss-btn min-h-[42px] px-5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                >
                  {submittingFeedback ? 'Sending...' : 'Submit'}
                </button>
              </div>

              {feedbackSent && (
                <p className="text-xs text-emerald-700 font-medium">
                  Thank you! Your input has been saved to the database.
                </p>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Personalized Recommendations Rail (matching mobile app) */}
      {recommendedProducts.length > 0 && (
        <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8 border-t border-[#E7E3DC]">
          <div className="mb-4">
            <h2 className="text-lg sm:text-xl font-semibold text-[#171514]">
              Recommended for You
            </h2>
            {recommendedReason && (
              <p className="text-xs text-[#6A625A] mt-0.5">{recommendedReason}</p>
            )}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recommendedProducts.map((rec) => (
              <button
                key={rec.productId}
                type="button"
                onClick={() => onSelectProduct(rec)}
                className="w-40 sm:w-44 shrink-0 text-left bg-white border border-[#E7E3DC] hover:border-[#171514] transition-colors cursor-pointer"
              >
                <div className="aspect-square bg-[#F4F0EA] overflow-hidden">
                  <SmartImage
                    src={rec.imageUrl}
                    alt={rec.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-[#171514] line-clamp-1">{rec.title}</p>
                  <p className="text-[11px] text-[#6A625A] line-clamp-1">{rec.brand || rec.category}</p>
                  <p className="text-xs font-mono font-semibold text-[#171514]">{formatINR(rec.price)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <footer className="border-t border-[#E7E3DC] bg-[#FAF9F7]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6A625A]">
          <span className="font-editorial text-lg font-semibold tracking-[0.1em] text-[#171514]">
            D-ZONE
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <span>Marketplace</span>
            <span>Groceries &amp; Kirana</span>
            <span>Health &amp; Pharmacy</span>
            <span>Food &amp; Dining</span>
            <span>UPI &amp; Cash on Delivery</span>
            <span>© {new Date().getFullYear()} D-Zone</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
