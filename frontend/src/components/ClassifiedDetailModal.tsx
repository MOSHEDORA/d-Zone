import { useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import {
  formatRelativeTime,
  reportClassifiedAd,
  sendClassifiedMessage,
  type ClassifiedListing,
} from '../lib/classifiedsClient';
import { formatINR } from '../lib/format';
import { ClassifiedImage } from './ClassifiedImage';

interface ClassifiedDetailModalProps {
  listing: ClassifiedListing;
  currentUid?: string | null;
  currentUserName?: string | null;
  onClose: () => void;
  onToggleFavorite: (listing: ClassifiedListing) => void;
  onOpenChat: (listing: ClassifiedListing) => void;
  onEdit?: (listing: ClassifiedListing) => void;
  onMarkStatus?: (listing: ClassifiedListing, status: 'active' | 'reserved' | 'sold' | 'paused') => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function ClassifiedDetailModal({
  listing,
  currentUid,
  currentUserName,
  onClose,
  onToggleFavorite,
  onOpenChat,
  onEdit,
  onMarkStatus,
  onRequireAuth,
  onNotify,
}: ClassifiedDetailModalProps) {
  const photos = listing.imageUrls?.length ? listing.imageUrls : listing.imageUrl ? [listing.imageUrl] : [];
  const [activeIdx, setActiveIdx] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerValue, setOfferValue] = useState(() =>
    listing.price > 0 ? String(Math.round(listing.price * 0.9)) : ''
  );
  const [offerNote, setOfferNote] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious / Fraud');
  const [reportDetails, setReportDetails] = useState('');

  const isOwner = Boolean(currentUid && currentUid === listing.sellerId);

  const handleSubmitOffer = async () => {
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    const amt = Number(offerValue);
    if (!Number.isFinite(amt) || amt < 0) {
      onNotify('Please enter a valid offer amount.');
      return;
    }
    setSendingOffer(true);
    try {
      await sendClassifiedMessage(listing.listingId, {
        senderName: currentUserName || 'Buyer',
        messageType: 'offer',
        offerAmount: amt,
        text: offerNote.trim() || `Hi! I'd like to offer ${formatINR(amt)} for "${listing.title}".`,
      });
      onNotify(`Offer of ${formatINR(amt)} sent to ${listing.sellerName}!`);
      setOfferOpen(false);
      onOpenChat(listing);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send offer.');
    } finally {
      setSendingOffer(false);
    }
  };

  const handleReport = async () => {
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    try {
      await reportClassifiedAd(listing.listingId, reportReason, reportDetails);
      onNotify('Ad reported. Our moderation team will review it.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#E5DED3] shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
        {/* Top bar */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-[#EFEAE1] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#0F766E] text-[11px] font-bold whitespace-nowrap">
              {listing.category}
            </span>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${
              listing.status === 'sold'
                ? 'bg-red-100 text-red-700'
                : listing.status === 'reserved'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
            }`}>
              {listing.status}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(listing)}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                listing.isFavorited
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-[#E5DED3] text-[#4A453F] hover:border-[#171514]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${listing.isFavorited ? 'fill-current' : ''}`} />
              <span>{listing.favoritesCount}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close listing details"
              className="w-9 h-9 rounded-lg border border-[#E5DED3] text-[#171514] hover:bg-[#F5F2EC] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 p-4 sm:p-6">
          {/* Left: Gallery & Specs */}
          <div className="lg:col-span-7 space-y-5">
            <div className="relative rounded-2xl overflow-hidden bg-[#171514] aspect-[4/3]">
              <ClassifiedImage
                src={photos[activeIdx]}
                alt={listing.title}
                className="w-full h-full object-contain bg-[#1C1A18]"
              />
              {listing.status === 'sold' && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <span className="px-6 py-2 rounded-lg border-2 border-white text-white font-bold text-xl tracking-[0.2em] uppercase -rotate-6">
                    Sold
                  </span>
                </div>
              )}
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i - 1 + photos.length) % photos.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#171514] inline-flex items-center justify-center shadow-md cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#171514] inline-flex items-center justify-center shadow-md cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-mono inline-flex items-center gap-1">
                <Eye className="w-3 h-3" /> {listing.viewsCount} views
              </div>
            </div>

            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {photos.map((p, idx) => (
                  <button
                    key={`${p}-${idx}`}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`w-16 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      activeIdx === idx ? 'border-[#0F766E]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ClassifiedImage src={p} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Key details grid */}
            <div className="rounded-xl border border-[#E5DED3] bg-[#FAF9F7] p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#171514]">Item Highlights</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[#6A625A] block">Condition</span>
                  <span className="font-semibold text-[#171514]">{listing.conditionGrade}</span>
                </div>
                {listing.brand && (
                  <div>
                    <span className="text-[#6A625A] block">Brand</span>
                    <span className="font-semibold text-[#171514]">{listing.brand}</span>
                  </div>
                )}
                {listing.itemAge && (
                  <div>
                    <span className="text-[#6A625A] block">Age</span>
                    <span className="font-semibold text-[#171514]">{listing.itemAge}</span>
                  </div>
                )}
                {listing.purchaseYear && (
                  <div>
                    <span className="text-[#6A625A] block">Purchase Year</span>
                    <span className="font-semibold text-[#171514]">{listing.purchaseYear}</span>
                  </div>
                )}
                {listing.subCategory && (
                  <div>
                    <span className="text-[#6A625A] block">Type</span>
                    <span className="font-semibold text-[#171514]">{listing.subCategory}</span>
                  </div>
                )}
                <div>
                  <span className="text-[#6A625A] block">Posted</span>
                  <span className="font-semibold text-[#171514]">{formatRelativeTime(listing.bumpedAt || listing.createdAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E2D8]">
                {listing.hasBill && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                    <Receipt className="w-3 h-3" /> Original Bill
                  </span>
                )}
                {listing.hasBox && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 text-sky-800 text-[11px] font-semibold">
                    <PackageCheck className="w-3 h-3" /> Original Box
                  </span>
                )}
                {listing.hasWarranty && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 text-[11px] font-semibold">
                    <ShieldCheck className="w-3 h-3" /> {listing.warrantyDetails || 'Warranty Available'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#171514]">Description</h3>
              <p className="text-sm text-[#3F3A34] leading-relaxed whitespace-pre-line">
                {listing.description}
              </p>
            </div>
          </div>

          {/* Right: Price, Actions, Seller, Safety */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#E5DED3] bg-white p-5 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-3xl font-bold text-[#171514] font-mono tabular-nums">
                    {listing.freeGiveaway ? 'FREE' : formatINR(listing.price)}
                  </p>
                  {listing.negotiable && !listing.freeGiveaway && (
                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-teal-50 text-[#0F766E] text-[11px] font-semibold">
                      <Tag className="w-3 h-3" /> Negotiable
                    </span>
                  )}
                </div>
              </div>
              <h2 className="text-lg font-bold text-[#171514] leading-snug">{listing.title}</h2>
              <div className="flex items-center gap-1.5 text-xs text-[#6A625A]">
                <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>
                  {listing.area ? `${listing.area}, ` : ''}{listing.city}
                  {listing.pincode ? ` - ${listing.pincode}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#6A625A]">
                <Calendar className="w-3.5 h-3.5" />
                <span>Listed {formatRelativeTime(listing.createdAt)}</span>
              </div>

              {isOwner ? (
                <div className="pt-3 border-t border-[#EFEAE1] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Manage Your Ad
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit?.(listing)}
                      className="h-10 rounded-xl border border-[#171514] text-xs font-semibold text-[#171514] hover:bg-[#F5F2EC] cursor-pointer"
                    >
                      Edit Ad
                    </button>
                    {listing.status !== 'sold' ? (
                      <button
                        type="button"
                        onClick={() => onMarkStatus?.(listing, 'sold')}
                        className="h-10 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                      >
                        Mark as Sold
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMarkStatus?.(listing, 'active')}
                        className="h-10 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        Relist Active
                      </button>
                    )}
                    {listing.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onMarkStatus?.(listing, 'reserved')}
                        className="h-9 col-span-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer"
                      >
                        Reserve for a Buyer
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-[#EFEAE1] space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUid) onRequireAuth();
                      else onOpenChat(listing);
                    }}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" /> Chat with Seller
                  </button>

                  {!listing.freeGiveaway && listing.status !== 'sold' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUid) onRequireAuth();
                        else setOfferOpen((v) => !v);
                      }}
                      className="w-full h-10 rounded-xl border-2 border-[#0F766E] text-[#0F766E] hover:bg-[#F0FDFA] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Tag className="w-4 h-4" /> Make an Offer
                    </button>
                  )}

                  {offerOpen && (
                    <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] space-y-2.5">
                      <label className="block text-xs font-bold text-[#0F766E]">
                        Your Offer Price (₹)
                      </label>
                      <div className="flex gap-2">
                        {[0.85, 0.9, 0.95].map((pct) => {
                          const val = Math.round(listing.price * pct);
                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => setOfferValue(String(val))}
                              className="flex-1 py-1 rounded-md bg-white border border-teal-200 text-[11px] font-mono font-semibold text-[#0F766E] cursor-pointer hover:bg-teal-100"
                            >
                              {formatINR(val)}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="number"
                        value={offerValue}
                        onChange={(e) => setOfferValue(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-teal-300 bg-white text-sm font-mono font-semibold"
                      />
                      <input
                        type="text"
                        value={offerNote}
                        onChange={(e) => setOfferNote(e.target.value)}
                        placeholder="Optional note (e.g. can pick up today)"
                        className="w-full h-9 px-3 rounded-lg border border-teal-200 bg-white text-xs"
                      />
                      <button
                        type="button"
                        disabled={sendingOffer}
                        onClick={handleSubmitOffer}
                        className="w-full h-9 rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {sendingOffer ? 'Sending Offer...' : 'Send Offer in Chat'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Seller Card */}
            <div className="rounded-2xl border border-[#E5DED3] bg-[#FAF9F7] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#0F766E] text-white font-bold text-sm flex items-center justify-center">
                    {(listing.sellerName || 'S').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#171514] flex items-center gap-1">
                      {listing.sellerName}
                      <BadgeCheck className="w-4 h-4 text-[#0F766E]" />
                    </p>
                    <p className="text-[11px] text-[#6A625A]">Local D-Zone Classifieds Seller</p>
                  </div>
                </div>
              </div>

              {listing.sellerPhone && !listing.hidePhone ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUid) onRequireAuth();
                    else setShowPhone((v) => !v);
                  }}
                  className="w-full h-9 rounded-lg border border-[#DDD6CB] bg-white text-xs font-semibold text-[#171514] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>{showPhone ? listing.sellerPhone : 'Show Seller Phone Number'}</span>
                </button>
              ) : (
                <p className="text-[11px] text-[#6A625A] italic">
                  Seller prefers in-app chat for privacy.
                </p>
              )}
            </div>

            {/* Safety Tips */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
              <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> Safe Buying Tips
              </p>
              <ul className="text-[11px] text-amber-800 space-y-1 list-disc pl-4">
                <li>Meet the seller in a safe, public place during daytime.</li>
                <li>Inspect the item, bill, and warranty before paying.</li>
                <li>Never send advance UPI deposits before meeting.</li>
              </ul>
            </div>

            {!isOwner && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => setReportOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#6A625A] hover:text-red-600 cursor-pointer"
                >
                  <Flag className="w-3 h-3" /> Report this ad
                </button>
                {reportOpen && (
                  <div className="mt-2 p-3 rounded-xl border border-red-200 bg-red-50/60 text-left space-y-2">
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-red-200 bg-white text-xs"
                    >
                      <option>Suspicious / Fraud</option>
                      <option>Already Sold</option>
                      <option>Duplicate / Spam</option>
                      <option>Prohibited Item</option>
                    </select>
                    <textarea
                      rows={2}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Brief details..."
                      className="w-full p-2 rounded-lg border border-red-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleReport}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
