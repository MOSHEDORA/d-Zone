import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Crosshair,
  HeartPulse,
  LayoutGrid,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatAuthError } from '../lib/firebase';
import { formatINR } from '../lib/format';
import {
  fetchDeliveryPricingQuote,
  type DeliveryPricingQuote,
} from '../lib/deliveryPricingClient';
import { classifyProductDeliveryTab } from '../lib/deliveryZone';
import {
  extractMaskedCard,
  fetchSavedAddresses,
  fetchSavedCards,
  isAddressDefault,
  isCardDefault,
  saveAddress,
  saveCard,
  type SavedAddress,
  type SavedCard,
} from '../lib/customerPrefsClient';
import { createGeoBroadcast, detectBrowserGps } from '../lib/geoDispatchClient';
import {
  attachOrdersToPayment,
  fetchPaymentGatewayConfig,
  processRealtimePayment,
  type PaymentGatewayConfig,
  type VerifiedPaymentReceipt,
} from '../lib/paymentClient';
import {
  checkServiceRegionAvailability,
  fetchPublicServiceRegions,
  type PublicServiceRegionConfig,
  type RegionAvailabilityCheck,
} from '../lib/serviceRegionClient';
import {
  fetchStoreCoupons,
  placeOrdersFromCart,
  removeCartItem,
  updateCartItemQuantity,
  validateStoreCoupon,
  type CreatedOrderSummary,
} from '../lib/storeService';
import {
  getDeliveryPromise,
  getSizeAvailableStock,
  normalizeCategory,
  SCHEMA_LIMITS,
  type CartItem,
  type CouponOffer,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type ServiceBooking,
  type StorefrontSection,
  type UserProfile,
} from '../types';
import { SmartImage } from './SmartImage';

const GROCERIES_CATEGORY: ProductCategory = 'Groceries & Essentials';
const PHARMACY_CATEGORY: ProductCategory = 'Health & Wellness';
const FOOD_CATEGORY: ProductCategory = 'Food & Restaurants';

type CartVertical = 'kirana' | 'food' | 'medicines' | 'services' | 'others';

interface CartDrawerProps {
  isOpen: boolean;
  userId: string | null;
  userProfile: UserProfile | null;
  cartItems: CartItem[];
  productsById: Record<string, Product>;
  activeSection?: StorefrontSection;
  serviceBookings?: ServiceBooking[];
  onOpenServices?: () => void;
  onClose: () => void;
  onViewOrders: () => void;
}

const BAG_VERTICALS: readonly {
  id: CartVertical;
  label: string;
  prefix: string;
  sla: string;
  accentClass: string;
  icon: typeof ShoppingBasket;
}[] = [
  {
    id: 'kirana',
    label: 'Kirana',
    prefix: 'KRN-',
    sla: 'Same-Day · 15–45 mins',
    accentClass: 'bg-[#047857] text-white border-[#047857]',
    icon: ShoppingBasket,
  },
  {
    id: 'food',
    label: 'Food',
    prefix: 'FOD-',
    sla: 'Same-Day · 20–45 mins',
    accentClass: 'bg-[#EA580C] text-white border-[#EA580C]',
    icon: UtensilsCrossed,
  },
  {
    id: 'medicines',
    label: 'Medicines',
    prefix: 'MED-',
    sla: 'Same-Day · Within 1–2 hrs',
    accentClass: 'bg-[#9E1B32] text-white border-[#9E1B32]',
    icon: HeartPulse,
  },
  {
    id: 'services',
    label: 'Services',
    prefix: 'SRV-',
    sla: 'Scheduled / Same-Day Pro',
    accentClass: 'bg-[#1D4ED8] text-white border-[#1D4ED8]',
    icon: Wrench,
  },
  {
    id: 'others',
    label: 'Others',
    prefix: 'MKT-',
    sla: 'Delivery in 2–7 Days',
    accentClass: 'bg-[#171514] text-white border-[#171514]',
    icon: LayoutGrid,
  },
];

function resolveItemVertical(item: CartItem, prod?: Product): Exclude<CartVertical, 'services'> {
  const cat = prod?.category || item.category || '';
  if (cat) {
    const norm = normalizeCategory(cat);
    if (norm === GROCERIES_CATEGORY) return 'kirana';
    if (norm === FOOD_CATEGORY) return 'food';
    if (norm === PHARMACY_CATEGORY) return 'medicines';
  }
  if (item.vertical === 'kirana' || item.vertical === 'food' || item.vertical === 'medicines') {
    return item.vertical;
  }
  return 'others';
}

function sectionToCartVertical(sec?: StorefrontSection): CartVertical {
  if (sec === 'groceries') return 'kirana';
  if (sec === 'food') return 'food';
  if (sec === 'pharmacy') return 'medicines';
  return 'others';
}

export function CartDrawer({
  isOpen,
  userId,
  userProfile,
  cartItems,
  productsById,
  activeSection = 'marketplace',
  serviceBookings = [],
  onOpenServices,
  onClose,
  onViewOrders,
}: CartDrawerProps) {
  const [selectedVertical, setSelectedVertical] = useState<CartVertical>(() =>
    sectionToCartVertical(activeSection)
  );
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [paymentStageLabel, setPaymentStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrders, setConfirmedOrders] = useState<string[]>([]);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedPaymentReceipt | null>(null);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [buyerGps, setBuyerGps] = useState<{ lat: number; lng: number; hasGps: boolean }>({
    lat: 0,
    lng: 0,
    hasGps: false,
  });
  const [locatingGps, setLocatingGps] = useState(false);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryPricingQuote | null>(null);
  const [publicRegions, setPublicRegions] = useState<PublicServiceRegionConfig | null>(null);
  const [regionCheck, setRegionCheck] = useState<RegionAvailabilityCheck | null>(null);
  const [coupons, setCoupons] = useState<CouponOffer[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponNotice, setCouponNotice] = useState('');
  const [couponError, setCouponError] = useState('');
  const [redeemLoyalty, setRedeemLoyalty] = useState(false);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);
  const [deliverySpeedMode, setDeliverySpeedMode] = useState<'normal' | 'quick' | 'scheduled'>('normal');
  const [deliverySlot, setDeliverySlot] = useState('Standard (2–5 Days)');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardHolder, setNewCardHolder] = useState('');
  const [newCardExpMonth, setNewCardExpMonth] = useState('12');
  const [newCardExpYear, setNewCardExpYear] = useState('2029');
  const [showAddrSuggestions, setShowAddrSuggestions] = useState(false);
  const profileSeededKeyRef = useRef<string>('');

  const groupedCart = useMemo(() => {
    const groups: Record<Exclude<CartVertical, 'services'>, CartItem[]> = {
      kirana: [],
      food: [],
      medicines: [],
      others: [],
    };
    for (const item of cartItems) {
      const v = resolveItemVertical(item, productsById[item.productId]);
      groups[v].push(item);
    }
    return groups;
  }, [cartItems, productsById]);

  const activeServiceCount = useMemo(
    () =>
      serviceBookings.filter(
        (b) => b.status !== 'completed' && b.status !== 'cancelled'
      ).length,
    [serviceBookings]
  );

  // Strictly match the user's selected storefront category (Food, Health, Kirana, Marketplace)
  useEffect(() => {
    const preferred = sectionToCartVertical(activeSection);
    setSelectedVertical(preferred);
    if (isOpen) {
      setErrorMsg('');
      if (step === 'confirmed' && preferred !== 'services' && groupedCart[preferred]?.length > 0) {
        setStep('bag');
      }
      void fetchPaymentGatewayConfig().then(setGatewayConfig);
      void fetchPublicServiceRegions().then(setPublicRegions).catch(() => {});
      void fetchStoreCoupons().then(setCoupons).catch(() => {});
      void fetchSavedAddresses().then(setSavedAddresses).catch(() => {});
      void fetchSavedCards().then((list) => {
        setSavedCards(list);
        if (list.length > 0 && !selectedCardId) {
          const def = list.find(isCardDefault) || list[0];
          setSelectedCardId(def.cardId);
        }
      }).catch(() => {});
    }
  }, [isOpen, activeSection]);

  useEffect(() => {
    if (!isOpen) {
      profileSeededKeyRef.current = '';
      return;
    }
    if (userProfile) {
      const seedKey = `${userProfile.uid}:${isOpen}`;
      if (profileSeededKeyRef.current !== seedKey) {
        profileSeededKeyRef.current = seedKey;
        setBuyerName(userProfile.displayName || '');
        setBuyerPhone(userProfile.phone || '');
        setShippingAddress(userProfile.addressLine || '');
        setShippingCity(userProfile.city || '');
        setShippingPostalCode(userProfile.postalCode || '');
      }
    }
  }, [userProfile, isOpen]);

  const activeBagItems =
    selectedVertical === 'services' ? [] : groupedCart[selectedVertical];
  const activeVerticalMeta =
    BAG_VERTICALS.find((v) => v.id === selectedVertical) || BAG_VERTICALS[4];

  const subtotal = activeBagItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const mrpTotal = activeBagItems.reduce((sum, item) => sum + item.mrp * item.quantity, 0);
  const totalSavings = Math.max(0, mrpTotal - subtotal);

  const quickRangeCheck = useMemo(() => {
    if (activeBagItems.length === 0) {
      return { eligible: false, reason: 'Add items to check Quick Delivery eligibility.' };
    }
    const targetCity = shippingCity.trim() || userProfile?.city || '';
    const targetPin = shippingPostalCode.trim() || userProfile?.postalCode || '';
    for (const item of activeBagItems) {
      const prod = productsById[item.productId];
      if (!prod) {
        return {
          eligible: false,
          reason: 'Quick Delivery is unavailable until product origin is verified. Choose Normal Delivery.',
        };
      }
      const cls = classifyProductDeliveryTab(prod, { city: targetCity, postalCode: targetPin });
      if (cls.tab !== 'quick' || !cls.isNearCustomer) {
        const fromLabel = cls.stockPincode
          ? `PIN ${cls.stockPincode}`
          : (prod.sellerCity || 'seller');
        const toLabel = targetPin ? `PIN ${targetPin}` : (targetCity || 'your location');
        return {
          eligible: false,
          reason:
            targetPin || targetCity
              ? `Quick Delivery is only available within 20 km of the seller (${fromLabel} to ${toLabel}: ${cls.reason}). Please choose Normal Delivery.`
              : 'Enter your 6-digit PIN code or city to check Quick Delivery availability (within 20 km).',
        };
      }
    }
    return {
      eligible: true,
      reason: 'Quick Delivery available within 20 km of the seller.',
    };
  }, [activeBagItems, productsById, shippingCity, shippingPostalCode, userProfile?.city, userProfile?.postalCode]);

  useEffect(() => {
    if (!quickRangeCheck.eligible && deliverySpeedMode === 'quick') {
      setDeliverySpeedMode('normal');
      setDeliverySlot('Standard (2–5 Days)');
    }
  }, [quickRangeCheck.eligible, deliverySpeedMode]);

  useEffect(() => {
    if (!isOpen || selectedVertical === 'services' || activeBagItems.length === 0) return;
    let active = true;
    const targetCity = shippingCity.trim() || userProfile?.city || 'Bengaluru';
    const targetPin = shippingPostalCode.trim() || userProfile?.postalCode || '';
    void fetchDeliveryPricingQuote({
      city: targetCity,
      postalCode: targetPin,
      vertical: selectedVertical,
      subtotal,
    })
      .then((q) => {
        if (active) setDeliveryQuote(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    isOpen,
    selectedVertical,
    activeBagItems.length,
    shippingCity,
    shippingPostalCode,
    userProfile?.city,
    userProfile?.postalCode,
    subtotal,
  ]);

  useEffect(() => {
    if (!isOpen || step !== 'checkout') return;
    let active = true;
    const cityToCheck = shippingCity.trim();
    if (cityToCheck.length < 2) {
      setRegionCheck(null);
      return;
    }
    void checkServiceRegionAvailability(cityToCheck, shippingPostalCode.trim())
      .then((res) => {
        if (active) setRegionCheck(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, step, shippingCity, shippingPostalCode]);

  const freeShippingThreshold =
    deliveryQuote?.freeDeliveryThreshold ??
    (selectedVertical === 'kirana' || selectedVertical === 'food' || selectedVertical === 'medicines'
      ? 299
      : 1999);
  const deliveryFee =
    activeBagItems.length === 0
      ? 0
      : deliveryQuote
        ? deliveryQuote.finalDeliveryFee
        : subtotal >= freeShippingThreshold
          ? 0
          : selectedVertical === 'others'
            ? 149
            : 29;
  const availableLoyaltyPoints = userProfile?.loyaltyPoints ?? 50;

  useEffect(() => {
    if (!isOpen || !userId || activeBagItems.length === 0 || selectedVertical === 'services') {
      if (appliedCouponCode || redeemLoyalty) {
        setCouponDiscount(0);
        setLoyaltyDiscount(0);
      }
      return;
    }
    if (!appliedCouponCode && !redeemLoyalty) {
      setCouponDiscount(0);
      setLoyaltyDiscount(0);
      return;
    }
    let active = true;
    void validateStoreCoupon({
      couponCode: appliedCouponCode,
      subtotal,
      vertical: selectedVertical,
      redeemLoyaltyPoints: redeemLoyalty,
    })
      .then((res) => {
        if (!active) return;
        setCouponDiscount(res.couponDiscount || 0);
        setLoyaltyDiscount(res.loyaltyDiscount || 0);
        setCouponError('');
      })
      .catch((err) => {
        if (!active) return;
        if (appliedCouponCode) {
          setAppliedCouponCode('');
          setCouponDiscount(0);
          setCouponNotice('');
          setCouponError(err instanceof Error ? err.message : 'Coupon no longer eligible.');
        }
      });
    return () => {
      active = false;
    };
  }, [isOpen, userId, activeBagItems.length, selectedVertical, subtotal, appliedCouponCode, redeemLoyalty]);

  const handleApplyCouponCode = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    setCouponError('');
    setCouponNotice('');
    if (!code) {
      setAppliedCouponCode('');
      setCouponDiscount(0);
      return;
    }
    if (!userId) {
      setCouponError('Please sign in first to apply promo coupons.');
      return;
    }
    try {
      const res = await validateStoreCoupon({
        couponCode: code,
        subtotal,
        vertical: selectedVertical,
        redeemLoyaltyPoints: redeemLoyalty,
      });
      setCouponInput(res.couponCode || code);
      setAppliedCouponCode(res.couponCode || code);
      setCouponDiscount(res.couponDiscount || 0);
      setLoyaltyDiscount(res.loyaltyDiscount || 0);
      setCouponNotice(res.message || `${code} applied!`);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Coupon not applicable.');
    }
  };

  const totalPayable = Math.max(0, subtotal - couponDiscount - loyaltyDiscount) + deliveryFee;
  const totalBagSavings = Math.round((totalSavings + couponDiscount + loyaltyDiscount) * 100) / 100;
  const estimatedPointsEarned = totalPayable >= 50 ? Math.max(1, Math.floor(Math.max(0, subtotal - couponDiscount - loyaltyDiscount) * 0.02)) : 0;

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || activeBagItems.length === 0 || selectedVertical === 'services') return;
    setErrorMsg('');

    if (
      buyerName.trim().length < 2 ||
      buyerPhone.trim().length < 6 ||
      shippingAddress.trim().length < 4 ||
      shippingCity.trim().length < 2 ||
      shippingPostalCode.trim().length < 4
    ) {
      setErrorMsg('Please complete all delivery fields before placing your order.');
      return;
    }

    setSubmitting(true);
    setVerifiedReceipt(null);
    try {
      const regRes = await checkServiceRegionAvailability(shippingCity, shippingPostalCode);
      setRegionCheck(regRes);
      if (!regRes.serviceable) {
        setErrorMsg(
          regRes.message ||
            `We have not expanded to ${shippingCity.trim()} yet. Orders are currently open only in ${regRes.activeCities.join(', ')}.`
        );
        return;
      }
      let paymentReceipt: VerifiedPaymentReceipt | null = null;
      if (paymentMethod === 'UPI' || paymentMethod === 'CARD') {
        setPaymentStageLabel(
          paymentMethod === 'UPI'
            ? 'Opening Real-Time UPI Checkout...'
            : 'Opening Secure Card Checkout...'
        );
        paymentReceipt = await processRealtimePayment({
          amountInr: totalPayable,
          method: paymentMethod,
          purpose: 'product_order',
          description: `D-Zone ${activeVerticalMeta.label} Bag (${activeBagItems.length} item${activeBagItems.length > 1 ? 's' : ''})`,
          customerName: buyerName,
          customerEmail: userProfile?.email,
          customerPhone: buyerPhone,
        });
      }

      setPaymentStageLabel(`Confirming ${activeVerticalMeta.label} Order...`);
      const createdOrders: CreatedOrderSummary[] = [];
      const maskedNewCard = newCardNumber.trim() ? extractMaskedCard(newCardNumber) : { brand: 'Card', last4: '' };
      const activeSavedCard = savedCards.find((c) => c.cardId === selectedCardId);
      const orderNumbers = await placeOrdersFromCart({
        buyerId: userId,
        buyerName,
        buyerPhone,
        shippingAddress,
        shippingCity,
        shippingPostalCode,
        paymentMethod,
        cartItems: activeBagItems,
        productsById,
        vertical: selectedVertical,
        cartItemIds: activeBagItems.map((i) => i.cartItemId),
        couponCode: appliedCouponCode || undefined,
        redeemLoyaltyPoints: redeemLoyalty,
        deliverySpeedMode,
        deliverySlot:
          deliverySpeedMode === 'scheduled'
            ? deliverySlot
            : selectedVertical === 'others'
              ? 'Standard (2–5 Days)'
              : activeVerticalMeta.sla,
        savedCardId: paymentMethod === 'CARD' && activeSavedCard ? activeSavedCard.cardId : undefined,
        cardBrand: paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4 ? maskedNewCard.brand : undefined,
        cardLast4: paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4 ? maskedNewCard.last4 : undefined,
        cardHolder: paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4 ? (newCardHolder.trim() || buyerName) : undefined,
        cardExpiryMonth: paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4 ? Number(newCardExpMonth) || 12 : undefined,
        cardExpiryYear: paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4 ? Number(newCardExpYear) || 2029 : undefined,
        onOrderCreated: (summary) => {
          createdOrders.push(summary);
        },
      });
      // Save used address & masked card to My Addresses / My Bank Cards
      void saveAddress({
        label: 'Home',
        recipientName: buyerName,
        phone: buyerPhone,
        addressLine: shippingAddress,
        city: shippingCity,
        postalCode: shippingPostalCode,
      }).then(() => fetchSavedAddresses().then(setSavedAddresses)).catch(() => {});
      if (paymentMethod === 'CARD' && !activeSavedCard && maskedNewCard.last4.length === 4) {
        void saveCard({
          cardholderName: newCardHolder.trim() || buyerName,
          brand: maskedNewCard.brand,
          last4: maskedNewCard.last4,
          expiryMonth: Number(newCardExpMonth) || 12,
          expiryYear: Number(newCardExpYear) || 2029,
        }).then(() => {
          setNewCardNumber('');
          return fetchSavedCards().then(setSavedCards);
        }).catch(() => {});
      }

      if (paymentReceipt) {
        void attachOrdersToPayment(paymentReceipt.paymentId, orderNumbers);
        setVerifiedReceipt(paymentReceipt);
      }

      for (const ord of createdOrders) {
        void createGeoBroadcast({
          broadcastType: 'order',
          referenceId: ord.orderId,
          referenceNumber: ord.orderNumber,
          category: ord.category,
          title: ord.productTitle,
          itemSummary: `${ord.size} × ${ord.quantity}`,
          amount: ord.totalAmount,
          paymentMethod,
          preferredVendorId: ord.sellerId,
          buyerName,
          buyerPhone,
          buyerAddress: shippingAddress,
          buyerCity: shippingCity,
          buyerPostalCode: shippingPostalCode,
          buyerLat: buyerGps.lat,
          buyerLng: buyerGps.lng,
          buyerHasGps: buyerGps.hasGps,
        }).catch(() => {});
      }
      setConfirmedOrders(orderNumbers);
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSubmitting(false);
      setPaymentStageLabel('');
    }
  };

  const handlePinCheckoutGps = async () => {
    setLocatingGps(true);
    setErrorMsg('');
    try {
      const pos = await detectBrowserGps({
        city: shippingCity,
        postalCode: shippingPostalCode,
      });
      setBuyerGps({ lat: pos.lat, lng: pos.lng, hasGps: true });
      if (pos.city) setShippingCity(pos.city);
      if (pos.postalCode) setShippingPostalCode(pos.postalCode);
      if (!shippingAddress.trim() && pos.formattedAddress) {
        setShippingAddress(pos.formattedAddress.slice(0, 180));
      } else if (!shippingAddress.trim() && pos.areaName) {
        setShippingAddress(pos.areaName);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to lock location.');
    } finally {
      setLocatingGps(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#171514]/50 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 w-full sm:max-w-md bg-white h-dvh sm:h-full shadow-2xl flex flex-col border-l border-[#E7E3DC] safe-top"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-[#E7E3DC] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {step === 'checkout' && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    aria-label="Back to bag"
                    onClick={() => setStep('bag')}
                    className="min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center text-[#4A453F] hover:text-[#171514] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </motion.button>
                )}
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
                    {step === 'bag'
                      ? 'Separate Vertical Bags'
                      : step === 'checkout'
                        ? `${activeVerticalMeta.label} Checkout`
                        : 'Order Confirmed'}
                  </h2>
                  <p className="text-[11px] font-mono text-[#6A625A]">
                    {activeVerticalMeta.prefix}* · {activeVerticalMeta.sla}
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                aria-label="Close bag"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#57524C] hover:text-[#171514] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            {/* Separate Bag Switcher for Kirana, Food, Medicines, Services & Others */}
            {step === 'bag' && (
              <div className="px-4 sm:px-5 py-2.5 bg-[#FAF9F7] border-b border-[#E7E3DC] flex flex-wrap gap-1.5">
                {BAG_VERTICALS.map((v) => {
                  const Icon = v.icon;
                  const count =
                    v.id === 'services' ? activeServiceCount : groupedCart[v.id].length;
                  const isActive = selectedVertical === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVertical(v.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isActive
                          ? v.accentClass
                          : 'bg-white border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{v.label}</span>
                      <span
                        className={`px-1 text-[10px] font-mono ${
                          isActive ? 'bg-white/20 text-white' : 'bg-[#EFECE6] text-[#171514]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5">
              {errorMsg && (
                <div className="mb-4 p-3 bg-[#9E1B32]/8 border border-[#9E1B32]/25 text-xs text-[#881327]">
                  {errorMsg}
                </div>
              )}

              <AnimatePresence mode="wait">
                {step === 'confirmed' ? (
                  <motion.div
                    key="cart-confirmed"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="py-10 text-center space-y-4"
                  >
                    <CheckCircle2 className="w-12 h-12 text-[#16A34A] mx-auto stroke-[1.6]" />
                    <h3 className="font-editorial text-3xl font-semibold text-[#171514]">
                      Thank you for your order
                    </h3>
                    <p className="text-sm text-[#57524C] leading-relaxed">
                      Your {activeVerticalMeta.label} order has been transmitted to the partner and
                      your other vertical bags remain safely saved.
                    </p>
                    <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-4 text-left space-y-1.5">
                      <p className="text-xs font-medium text-[#6A625A]">Order References</p>
                      {confirmedOrders.map((num) => (
                        <p key={num} className="text-sm font-mono font-medium text-[#171514]">
                          {num} — Preparing Dispatch
                        </p>
                      ))}
                      {verifiedReceipt && (
                        <div className="pt-2 mt-2 border-t border-[#E7E3DC] text-xs text-[#166534] space-y-0.5">
                          <p className="font-semibold">
                            Paid {formatINR(verifiedReceipt.amountInr)} via{' '}
                            {verifiedReceipt.instrumentSummary}
                          </p>
                          <p className="font-mono text-[11px] text-[#57524C]">
                            Payment ID: {verifiedReceipt.paymentId}
                          </p>
                        </div>
                      )}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setStep('bag');
                        onClose();
                        onViewOrders();
                      }}
                      className="gloss-btn w-full min-h-[46px] bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium cursor-pointer"
                    >
                      Track Live Order Path
                    </motion.button>
                  </motion.div>
                ) : step === 'bag' ? (
                  selectedVertical === 'services' ? (
                    <motion.div
                      key="cart-services-tab"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      className="space-y-4"
                    >
                      <div className="bg-[#EFF6FF] border border-[#BFDBFE] p-4 space-y-1">
                        <p className="text-xs font-semibold text-[#1D4ED8] uppercase tracking-wider">
                          Services Bag (`SRV-`)
                        </p>
                        <p className="text-xs text-[#4A453F]">
                          Service bookings and inspection estimates are scheduled separately from
                          Kirana, Food, Medicines, and Marketplace shipments.
                        </p>
                      </div>

                      {serviceBookings.length === 0 ? (
                        <div className="py-10 text-center space-y-3 border border-[#E7E3DC] p-5">
                          <Wrench className="w-9 h-9 text-[#1D4ED8] mx-auto" />
                          <p className="text-sm font-semibold text-[#171514]">
                            No active service bookings
                          </p>
                          <p className="text-xs text-[#6A625A]">
                            Search verified nearby technicians with live Geoapify distance &amp; cost
                            estimation.
                          </p>
                          {onOpenServices && (
                            <button
                              type="button"
                              onClick={onOpenServices}
                              className="px-4 py-2 bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                            >
                              Browse Services Hub
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {serviceBookings.slice(0, 8).map((sb) => (
                            <div
                              key={sb.bookingId}
                              className="border border-[#E7E3DC] p-3.5 bg-white space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-[#1D4ED8]">
                                  {sb.bookingNumber || sb.bookingId}
                                </span>
                                <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#FAF9F7] border border-[#E7E3DC] uppercase">
                                  {sb.status}
                                </span>
                              </div>
                              <p className="font-semibold text-[#171514]">{sb.serviceTitle}</p>
                              <p className="text-[#6A625A]">
                                {sb.category} · {sb.city} · {formatINR(sb.price)}
                              </p>
                            </div>
                          ))}
                          {onOpenServices && (
                            <button
                              type="button"
                              onClick={onOpenServices}
                              className="w-full py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                            >
                              Manage Service Bookings &amp; Quotes
                            </button>
                          )}
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`cart-bag-${selectedVertical}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {activeBagItems.length === 0 ? (
                        <div className="py-16 text-center space-y-3">
                          <ShoppingBag className="w-10 h-10 text-[#C5BCB0] mx-auto stroke-[1.4]" />
                          <h3 className="font-editorial text-2xl font-semibold text-[#171514]">
                            Your {activeVerticalMeta.label} bag is empty
                          </h3>
                          <p className="text-sm text-[#6A625A]">
                            Add items from {activeVerticalMeta.label} ({activeVerticalMeta.sla}) —
                            each vertical maintains its own independent bag and checkout.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-5">
                          <AnimatePresence initial={false}>
                            {activeBagItems.map((item) => {
                              const liveProd = productsById[item.productId];
                              const sizeStockAvailable = liveProd
                                ? getSizeAvailableStock(liveProd, item.size)
                                : SCHEMA_LIMITS.MAX_QUANTITY;
                              const maxAllowed = Math.min(
                                SCHEMA_LIMITS.MAX_QUANTITY,
                                sizeStockAvailable
                              );
                              const canIncrement = item.quantity < maxAllowed;

                              return (
                                <motion.div
                                  key={item.cartItemId}
                                  layout
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, x: 24 }}
                                  transition={{ duration: 0.2 }}
                                  className="flex gap-4 pb-5 border-b border-[#F2EFE9]"
                                >
                                  <div className="w-20 h-26 bg-[#F4F0EA] shrink-0 overflow-hidden">
                                    <SmartImage
                                      src={item.imageUrl}
                                      alt={item.title}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-xs text-[#6A625A] truncate">
                                        {item.storeName || item.brand}
                                        {liveProd?.verticalCode
                                          ? ` · ${liveProd.verticalCode}`
                                          : ''}
                                      </p>
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.88 }}
                                        aria-label="Remove item"
                                        onClick={() =>
                                          userId &&
                                          void removeCartItem(
                                            userId,
                                            item.cartItemId,
                                            selectedVertical
                                          )
                                        }
                                        className="p-1.5 -m-1.5 text-[#8A8178] hover:text-[#9E1B32] cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </motion.button>
                                    </div>
                                    <h4 className="text-sm font-semibold text-[#171514] truncate">
                                      {item.title}
                                    </h4>
                                    {(() => {
                                      const sla = getDeliveryPromise(
                                        liveProd?.category || item.category,
                                        liveProd?.attributes?.prepTimeMins
                                      );
                                      return (
                                        <p
                                          className={`text-[11px] font-semibold mt-0.5 ${
                                            sla.isSameDay ? 'text-[#047857]' : 'text-[#57524C]'
                                          }`}
                                        >
                                          {sla.badgeText}
                                        </p>
                                      );
                                    })()}
                                    <p className="text-xs text-[#6A625A] mt-0.5 tabular-nums">
                                      {item.size === 'Standard'
                                        ? `${item.color} · `
                                        : item.size === 'Free Size'
                                          ? `Free Size · ${item.color} · `
                                          : `Option: ${item.size} · ${item.color} · `}
                                      <span
                                        className={
                                          sizeStockAvailable <= 0
                                            ? 'text-[#DC2626] font-medium'
                                            : sizeStockAvailable <= 3
                                              ? 'text-[#D97706] font-medium'
                                              : ''
                                        }
                                      >
                                        {sizeStockAvailable > 0
                                          ? `${sizeStockAvailable} left`
                                          : 'Out of stock'}
                                      </span>
                                    </p>
                                    <div className="flex items-center justify-between mt-3">
                                      <div className="inline-flex items-center border border-[#DCD5CA]">
                                        <button
                                          type="button"
                                          aria-label="Decrease quantity"
                                          onClick={() =>
                                            userId &&
                                            void updateCartItemQuantity(
                                              userId,
                                              item.cartItemId,
                                              item.quantity - 1,
                                              selectedVertical
                                            )
                                          }
                                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] cursor-pointer"
                                        >
                                          <Minus className="w-3.5 h-3.5" />
                                        </button>
                                        <span className="px-3 text-xs font-mono tabular-nums">
                                          {item.quantity}
                                        </span>
                                        <button
                                          type="button"
                                          aria-label="Increase quantity"
                                          disabled={!canIncrement}
                                          onClick={() =>
                                            userId &&
                                            canIncrement &&
                                            void updateCartItemQuantity(
                                              userId,
                                              item.cartItemId,
                                              item.quantity + 1,
                                              selectedVertical
                                            )
                                          }
                                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4A453F] hover:bg-[#F3EFEA] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                      <span className="text-sm font-semibold font-mono tabular-nums text-[#171514]">
                                        {formatINR(item.price * item.quantity)}
                                      </span>
                                    </div>
                                  </div>
                                </motion.div>
                              );
                            })}
                          </AnimatePresence>

                          {/* DZone Promo Coupons & Rewards Points */}
                          <div className="p-3.5 bg-[#FAF9F7] border border-[#E7E3DC] space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5 text-[#9E1B32]" />
                                <span>DZone Coupons &amp; Super Savings</span>
                              </p>
                              {totalBagSavings > 0 && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                                  Saving {formatINR(totalBagSavings)}
                                </span>
                              )}
                            </div>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={couponInput}
                                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                placeholder="Promo code (e.g. DZONE50)"
                                className="flex-1 min-h-[36px] px-2.5 text-xs font-mono uppercase bg-white border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                              />
                              {appliedCouponCode ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAppliedCouponCode('');
                                    setCouponDiscount(0);
                                    setCouponInput('');
                                    setCouponNotice('');
                                    setCouponError('');
                                  }}
                                  className="px-3 min-h-[36px] border border-[#9E1B32] text-[#9E1B32] bg-white text-xs font-semibold cursor-pointer"
                                >
                                  Remove
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleApplyCouponCode()}
                                  className="px-3 min-h-[36px] bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Apply
                                </button>
                              )}
                            </div>

                            {coupons.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {coupons.map((cp) => {
                                  const isApplied = appliedCouponCode === cp.code;
                                  const eligible = subtotal >= cp.minOrder;
                                  return (
                                    <button
                                      key={cp.code}
                                      type="button"
                                      onClick={() => {
                                        setCouponInput(cp.code);
                                        void handleApplyCouponCode(cp.code);
                                      }}
                                      className={`px-2 py-1 text-[10px] border text-left transition-colors cursor-pointer ${
                                        isApplied
                                          ? 'bg-[#ECFDF5] border-[#047857] text-[#047857] font-semibold'
                                          : eligible
                                            ? 'bg-white border-[#DCD5CA] hover:border-[#171514] text-[#171514]'
                                            : 'bg-[#F5F2EC] border-[#E7E3DC] text-[#8A8178]'
                                      }`}
                                      title={cp.description}
                                    >
                                      <span className="font-mono font-bold">{cp.code}</span> · {cp.title}
                                      {!eligible ? ` (Min ₹${cp.minOrder})` : ''}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {couponNotice && (
                              <p className="text-[11px] font-medium text-[#047857]">{couponNotice}</p>
                            )}
                            {couponError && (
                              <p className="text-[11px] font-medium text-[#9E1B32]">{couponError}</p>
                            )}

                            {/* D-Zone Rewards Wallet Toggle */}
                            <div className="pt-2 border-t border-[#E7E3DC] flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <Wallet className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-medium text-[#171514] truncate">
                                    D-Zone Rewards: <strong className="font-mono">{availableLoyaltyPoints} pts</strong> (₹{availableLoyaltyPoints})
                                  </p>
                                  <p className="text-[10px] text-[#6A625A]">
                                    Redeem up to 20% off · Earn +{estimatedPointsEarned} pts on order
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={availableLoyaltyPoints <= 0}
                                onClick={() => setRedeemLoyalty((v) => !v)}
                                className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer shrink-0 disabled:opacity-45 ${
                                  redeemLoyalty
                                    ? 'bg-[#D97706] text-white border-[#D97706]'
                                    : 'bg-white text-[#171514] border-[#DCD5CA]'
                                }`}
                              >
                                {redeemLoyalty
                                  ? `Using -₹${loyaltyDiscount}`
                                  : 'Use Points'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )
                ) : (
                  <motion.form
                    key="cart-checkout"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    id="checkout-form"
                    onSubmit={handleCheckoutSubmit}
                    className="space-y-4"
                  >
                    <div className="p-3 bg-[#FAF9F7] border border-[#E7E3DC] space-y-1 text-xs">
                      <p className="font-semibold text-[#171514]">
                        Checking Out: {activeVerticalMeta.label} Bag ({activeBagItems.length}{' '}
                        {activeBagItems.length === 1 ? 'item' : 'items'})
                      </p>
                      <p className="text-[#047857] font-medium">
                        {activeVerticalMeta.prefix}* Order Prefix · {activeVerticalMeta.sla}
                        {(selectedVertical === 'kirana' ||
                          selectedVertical === 'food' ||
                          selectedVertical === 'medicines') &&
                          ' · Strict 20 km Local Radius'}
                      </p>
                      {publicRegions?.restrictToConfiguredRegions && (
                        <p className="text-[11px] text-[#57524C] pt-0.5">
                          Currently accepting bookings in:{' '}
                          <strong className="text-[#171514]">{publicRegions.summaryLabel}</strong>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6A625A]">
                        1. Delivery Destination
                      </p>
                      <button
                        type="button"
                        disabled={locatingGps}
                        onClick={() => void handlePinCheckoutGps()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#DCD5CA] hover:border-[#171514] bg-[#FAF9F7] text-[#171514] cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3 text-[#9E1B32]" />
                        <span>
                          {locatingGps
                            ? 'Locating...'
                            : buyerGps.hasGps
                              ? `GPS Pinned (${buyerGps.lat.toFixed(2)}, ${buyerGps.lng.toFixed(2)})`
                              : 'Pin GPS via Geoapify'}
                        </span>
                      </button>
                    </div>
                    {savedAddresses.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#6A625A]">
                          Saved Addresses (tap to fill)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {savedAddresses.slice(0, 4).map((a) => (
                            <button
                              key={a.addressId}
                              type="button"
                              onClick={() => {
                                if (a.recipientName) setBuyerName(a.recipientName);
                                if (a.phone) setBuyerPhone(a.phone);
                                setShippingAddress(a.addressLine);
                                setShippingCity(a.city);
                                setShippingPostalCode(a.postalCode);
                                setShowAddrSuggestions(false);
                                if (buyerGps.hasGps) setBuyerGps({ lat: 0, lng: 0, hasGps: false });
                              }}
                              className="px-2.5 py-1 text-[11px] bg-[#FAF9F7] border border-[#DCD5CA] hover:border-[#171514] text-left cursor-pointer"
                            >
                              <span className="font-semibold text-[#171514]">{a.label}</span>
                              <span className="text-[#6A625A]"> · {a.city} {a.postalCode}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs text-[#4A453F] mb-1">Recipient Name</label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#4A453F] mb-1">Phone Number</label>
                      <input
                        type="tel"
                        required
                        maxLength={24}
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="Enter phone number"
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    </div>
                    <div className="relative">
                      <label className="block text-xs text-[#4A453F] mb-1">Street Address</label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={shippingAddress}
                        onFocus={() => setShowAddrSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowAddrSuggestions(false), 180)}
                        onChange={(e) => {
                          setShippingAddress(e.target.value);
                          setShowAddrSuggestions(true);
                        }}
                        placeholder="Flat / Street / Area"
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                      {showAddrSuggestions && savedAddresses.length > 0 && (() => {
                        const q = shippingAddress.trim().toLowerCase();
                        const matches = savedAddresses.filter((a) =>
                          !q ||
                          `${a.label} ${a.addressLine} ${a.city} ${a.postalCode}`
                            .toLowerCase()
                            .includes(q)
                        );
                        if (matches.length === 0) return null;
                        return (
                          <div className="absolute left-0 right-0 top-full z-20 bg-white border border-[#DCD5CA] shadow-lg max-h-44 overflow-y-auto">
                            {matches.map((a) => (
                              <button
                                key={a.addressId}
                                type="button"
                                onMouseDown={() => {
                                  if (a.recipientName) setBuyerName(a.recipientName);
                                  if (a.phone) setBuyerPhone(a.phone);
                                  setShippingAddress(a.addressLine);
                                  setShippingCity(a.city);
                                  setShippingPostalCode(a.postalCode);
                                  setShowAddrSuggestions(false);
                                }}
                                className="w-full px-3 py-2 text-left text-xs hover:bg-[#FAF9F7] border-b border-[#F3F0EA] last:border-b-0 cursor-pointer"
                              >
                                <p className="font-semibold text-[#171514]">
                                  {a.label}{isAddressDefault(a) ? ' · Default' : ''}
                                </p>
                                <p className="text-[#6A625A] truncate">
                                  {a.addressLine}, {a.city} {a.postalCode}
                                </p>
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#4A453F] mb-1">City</label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={shippingCity}
                          onChange={(e) => {
                            setShippingCity(e.target.value);
                            if (buyerGps.hasGps) setBuyerGps({ lat: 0, lng: 0, hasGps: false });
                          }}
                          placeholder="e.g. Bengaluru"
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#4A453F] mb-1">PIN Code</label>
                        <input
                          type="text"
                          required
                          maxLength={16}
                          value={shippingPostalCode}
                          onChange={(e) => {
                            setShippingPostalCode(e.target.value);
                            if (buyerGps.hasGps) setBuyerGps({ lat: 0, lng: 0, hasGps: false });
                          }}
                          placeholder="e.g. 560001"
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                        />
                      </div>
                    </div>

                    {regionCheck && !regionCheck.serviceable && (
                      <div className="p-3 bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#9E1B32] leading-relaxed">
                        <strong>Expansion Notice:</strong> {regionCheck.message}
                      </div>
                    )}

                    {/* DZone Quick vs Scheduled Delivery Slot Selector */}
                    <div className="pt-3 border-t border-[#EFECE6] space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6A625A]">
                        2. Delivery Speed &amp; Preferred Slot
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDeliverySpeedMode('normal');
                            setDeliverySlot('Standard (2–5 Days)');
                          }}
                          className={`p-2.5 border text-left text-xs transition-colors cursor-pointer ${
                            deliverySpeedMode === 'normal'
                              ? 'border-[#171514] bg-[#171514] text-white'
                              : 'border-[#DCD5CA] bg-white text-[#4A453F]'
                          }`}
                        >
                          <p className="font-semibold">Normal</p>
                          <p className="text-[10px] mt-0.5 opacity-85">2–7 Days</p>
                        </button>
                        <button
                          type="button"
                          disabled={!quickRangeCheck.eligible}
                          onClick={() => {
                            if (!quickRangeCheck.eligible) return;
                            setDeliverySpeedMode('quick');
                            setDeliverySlot(
                              selectedVertical === 'others'
                                ? 'Express (Same-Day)'
                                : activeVerticalMeta.sla
                            );
                          }}
                          className={`p-2.5 border text-left text-xs transition-colors ${
                            !quickRangeCheck.eligible ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            deliverySpeedMode === 'quick'
                              ? 'border-[#047857] bg-[#ECFDF5] text-[#047857]'
                              : 'border-[#DCD5CA] bg-white text-[#4A453F]'
                          }`}
                        >
                          <p className="font-semibold inline-flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            <span>Quick</span>
                          </p>
                          <p className="text-[10px] mt-0.5 opacity-85">
                            {quickRangeCheck.eligible ? activeVerticalMeta.sla : 'Out of 20 km'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeliverySpeedMode('scheduled');
                            if (!deliverySlot || deliverySlot.includes('Express') || deliverySlot.includes('Standard')) {
                              setDeliverySlot('Today · 6 PM – 9 PM');
                            }
                          }}
                          className={`p-2.5 border text-left text-xs transition-colors cursor-pointer ${
                            deliverySpeedMode === 'scheduled'
                              ? 'border-[#171514] bg-[#171514] text-white'
                              : 'border-[#DCD5CA] bg-white text-[#4A453F]'
                          }`}
                        >
                          <p className="font-semibold inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Scheduled</span>
                          </p>
                          <p className="text-[10px] mt-0.5 opacity-85">Pick slot</p>
                        </button>
                      </div>
                      {!quickRangeCheck.eligible && activeBagItems.length > 0 && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#F59E0B]/40 text-[11px] text-[#92400E] leading-relaxed">
                          {quickRangeCheck.reason}
                        </div>
                      )}

                      {deliverySpeedMode === 'scheduled' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            'Today · 6 PM – 9 PM',
                            'Tomorrow · 7 AM – 10 AM',
                            'Tomorrow · 10 AM – 1 PM',
                            'Tomorrow · 5 PM – 8 PM',
                          ].map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => setDeliverySlot(slot)}
                              className={`px-2.5 py-2 border text-[11px] font-medium cursor-pointer transition-colors ${
                                deliverySlot === slot
                                  ? 'border-[#9E1B32] bg-[#FFF1F2] text-[#9E1B32] font-semibold'
                                  : 'border-[#DCD5CA] bg-white text-[#4A453F] hover:border-[#171514]'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#EFECE6]">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6A625A] mb-2.5">
                        3. Payment Method
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'UPI', label: 'UPI' },
                            { id: 'CARD', label: 'Card' },
                            { id: 'COD', label: 'Cash (COD)' },
                          ] as const
                        ).map((pm) => (
                          <motion.button
                            key={pm.id}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`min-h-[44px] px-2 text-xs font-medium border transition-colors cursor-pointer ${
                              paymentMethod === pm.id
                                ? 'border-[#171514] bg-[#171514] text-white'
                                : 'border-[#DCD5CA] text-[#4A453F] hover:border-[#171514]'
                            }`}
                          >
                            {pm.label}
                          </motion.button>
                        ))}
                      </div>
                      {paymentMethod === 'CARD' && (
                        <div className="mt-3 p-3 bg-[#FAF9F7] border border-[#E7E3DC] space-y-2.5">
                          <p className="text-[11px] font-semibold text-[#171514]">
                            Saved Bank Cards (masked only · never stores CVV or full number)
                          </p>
                          {savedCards.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {savedCards.map((c) => {
                                const active = selectedCardId === c.cardId;
                                return (
                                  <button
                                    key={c.cardId}
                                    type="button"
                                    onClick={() => {
                                      setSelectedCardId(active ? '' : c.cardId);
                                      setNewCardNumber('');
                                    }}
                                    className={`px-2.5 py-1.5 text-[11px] border cursor-pointer text-left ${
                                      active
                                        ? 'border-[#171514] bg-[#171514] text-white'
                                        : 'border-[#DCD5CA] bg-white text-[#171514]'
                                    }`}
                                  >
                                    <span className="font-semibold">{c.brand} •••• {c.last4}</span>
                                    <span className="opacity-75 ml-1">
                                      {String(c.expiryMonth).padStart(2, '0')}/{c.expiryYear}
                                    </span>
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setSelectedCardId('')}
                                className={`px-2.5 py-1.5 text-[11px] border cursor-pointer ${
                                  !selectedCardId
                                    ? 'border-[#9E1B32] bg-[#FFF1F2] text-[#9E1B32] font-semibold'
                                    : 'border-[#DCD5CA] bg-white text-[#4A453F]'
                                }`}
                              >
                                + New Card
                              </button>
                            </div>
                          )}
                          {(!selectedCardId || savedCards.length === 0) && (
                            <div className="space-y-2 pt-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="Card Number (only brand & last 4 saved)"
                                value={newCardNumber}
                                onChange={(e) => setNewCardNumber(e.target.value.replace(/[^\d\s]/g, '').slice(0, 23))}
                                className="w-full min-h-[38px] px-2.5 text-xs font-mono bg-white border border-[#DCD5CA]"
                              />
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  type="text"
                                  placeholder="Holder Name"
                                  value={newCardHolder}
                                  onChange={(e) => setNewCardHolder(e.target.value)}
                                  className="col-span-1 min-h-[38px] px-2 text-xs bg-white border border-[#DCD5CA]"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={12}
                                  placeholder="MM"
                                  value={newCardExpMonth}
                                  onChange={(e) => setNewCardExpMonth(e.target.value)}
                                  className="min-h-[38px] px-2 text-xs font-mono bg-white border border-[#DCD5CA]"
                                />
                                <input
                                  type="number"
                                  min={2024}
                                  max={2099}
                                  placeholder="YYYY"
                                  value={newCardExpYear}
                                  onChange={(e) => setNewCardExpYear(e.target.value)}
                                  className="min-h-[38px] px-2 text-xs font-mono bg-white border border-[#DCD5CA]"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {(paymentMethod === 'UPI' || paymentMethod === 'CARD') &&
                        gatewayConfig &&
                        !gatewayConfig.configured && (
                          <p className="text-[11px] text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] px-2.5 py-2 mt-2">
                            Live UPI/Card keys are not configured yet on the server. Select Cash
                            (COD) for instant order placement.
                          </p>
                        )}
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            {/* Footer Totals & CTA */}
            {step !== 'confirmed' && selectedVertical !== 'services' && activeBagItems.length > 0 && (
              <div className="px-5 sm:px-6 py-4 sm:py-5 border-t border-[#E7E3DC] bg-[#FAF9F7] safe-bottom space-y-3">
                {/* Amazon / Swiggy Free-Delivery Progress Bar */}
                <div className="p-2.5 rounded-lg bg-white border border-[#E7E3DC]">
                  <div className="flex items-center justify-between text-[11px] font-medium mb-1.5">
                    <span className={deliveryFee === 0 ? 'text-[#047857]' : 'text-[#4A453F]'}>
                      {deliveryFee === 0
                        ? 'Complimentary instant delivery unlocked'
                        : `Add ${formatINR(freeShippingThreshold - subtotal)} more for FREE delivery`}
                    </span>
                    <span className="font-mono text-[#6A625A]">
                      {Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100))}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100))}%`,
                      }}
                      transition={{ duration: 0.35 }}
                      className={`h-full rounded-full ${
                        deliveryFee === 0 ? 'bg-[#047857]' : 'bg-[#9E1B32]'
                      }`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#57524C]">
                    <span>{activeVerticalMeta.label} Bag Subtotal</span>
                    <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
                  </div>
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-xs text-[#16A34A]">
                      <span>MRP Discount Savings</span>
                      <span className="font-mono tabular-nums">-{formatINR(totalSavings)}</span>
                    </div>
                  )}
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-xs text-[#047857] font-medium">
                      <span>Coupon ({appliedCouponCode})</span>
                      <span className="font-mono tabular-nums">-{formatINR(couponDiscount)}</span>
                    </div>
                  )}
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-xs text-[#D97706] font-medium">
                      <span>Rewards Wallet Points</span>
                      <span className="font-mono tabular-nums">-{formatINR(loyaltyDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-[#57524C]">
                    <span>
                      Delivery ({deliveryQuote?.areaLabel || shippingCity || 'Local Area'})
                    </span>
                    <span>
                      {deliveryFee === 0
                        ? `Complimentary (₹${freeShippingThreshold}+)`
                        : formatINR(deliveryFee)}
                    </span>
                  </div>
                  {deliveryQuote && (
                    <div className="p-2 rounded-lg bg-white border border-[#EFECE6] text-[11px] text-[#57524C] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#171514]">
                          ⛽ Petrol in {deliveryQuote.city}: {formatINR(deliveryQuote.petrolPricePerLitre)}/L
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border ${
                            deliveryQuote.configuredByAdmin
                              ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                              : 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                          }`}
                        >
                          {deliveryQuote.configuredByAdmin
                            ? 'Admin Rate'
                            : 'Suggested Until Admin Sets'}
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-[#6A625A]">
                        Fuel ({deliveryQuote.effectiveDistanceKm} km × {formatINR(deliveryQuote.fuelCostPerKm)}/km):{' '}
                        {formatINR(deliveryQuote.fuelCost)} + Rider Effort: {formatINR(deliveryQuote.riderHandlingCost)}
                        {deliveryQuote.surgeFee > 0 ? ` + Surge: ${formatINR(deliveryQuote.surgeFee)}` : ''} ={' '}
                        {formatINR(deliveryQuote.rawDeliveryFee)}
                      </p>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold text-[#171514] pt-2 border-t border-[#E7E3DC]">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums">{formatINR(totalPayable)}</span>
                  </div>
                </div>

                {errorMsg && step === 'checkout' && (
                  <p className="text-xs text-[#9E1B32] bg-[#FFF1F2] border border-[#FECDD3] px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                {step === 'bag' ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setStep('checkout')}
                    className="gloss-btn w-full min-h-[48px] bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Checkout {activeVerticalMeta.label} Bag</span>
                  </motion.button>
                ) : (
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    form="checkout-form"
                    disabled={submitting || (regionCheck !== null && !regionCheck.serviceable)}
                    className="gloss-btn w-full min-h-[48px] bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submitting
                      ? paymentStageLabel || 'Confirming Order...'
                      : regionCheck !== null && !regionCheck.serviceable
                        ? `Not Expanded to ${shippingCity.trim() || 'This City'} Yet`
                        : paymentMethod === 'COD'
                          ? `Place ${activeVerticalMeta.label} Order (COD) · ${formatINR(totalPayable)}`
                          : `Pay ${formatINR(totalPayable)} via ${paymentMethod}`}
                  </motion.button>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
