import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { compressAttachedImage } from '../lib/imageUpload';
import {
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  createClassifiedAd,
  updateClassifiedAd,
  uploadClassifiedImage,
  type ClassifiedListing,
} from '../lib/classifiedsClient';
import { formatINR } from '../lib/format';
import { ClassifiedImage } from './ClassifiedImage';

interface ClassifiedPostWizardProps {
  initialAd?: ClassifiedListing | null;
  defaultName?: string;
  defaultCity?: string;
  defaultPhone?: string;
  onSuccess: (ad: ClassifiedListing, isEdit: boolean) => void;
  onCancel: () => void;
  onNotify: (msg: string) => void;
}

const SUBCAT_HINTS: Record<string, string> = {
  'Cars & Bikes': 'Motorcycle, Scooter, Car, Spare Parts...',
  'Mobiles & Tablets': 'Smartphone, Tablet, Smartwatch, Charger...',
  'Electronics & Appliances': 'Laptop, TV, Fridge, AC, Washing Machine, Camera...',
  'Furniture & Home': 'Sofa, Bed, Dining Table, Wardrobe, Study Desk...',
  'Fashion & Accessories': 'Watch, Jacket, Shoes, Handbag, Saree...',
  'Books & Sports': 'Textbooks, Novels, Bicycle, Gym Equipment, Guitar...',
  'Rentals & Property': '1BHK, 2BHK, PG/Hostel, Office Space...',
  Others: 'Baby Gear, Musical Instrument, Collectibles...',
};

export function ClassifiedPostWizard({
  initialAd,
  defaultName = '',
  defaultCity = 'Hyderabad',
  defaultPhone = '',
  onSuccess,
  onCancel,
  onNotify,
}: ClassifiedPostWizardProps) {
  const isEdit = Boolean(initialAd);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [category, setCategory] = useState(initialAd?.category || CLASSIFIED_CATEGORIES[1]);
  const [subCategory, setSubCategory] = useState(initialAd?.subCategory || '');
  const [title, setTitle] = useState(initialAd?.title || '');
  const [brand, setBrand] = useState(initialAd?.brand || '');
  const [conditionGrade, setConditionGrade] = useState(initialAd?.conditionGrade || 'Gently Used');
  const [purchaseYear, setPurchaseYear] = useState(initialAd?.purchaseYear ? String(initialAd.purchaseYear) : '');
  const [itemAge, setItemAge] = useState(initialAd?.itemAge || '');
  const [hasBill, setHasBill] = useState(Boolean(initialAd?.hasBill));
  const [hasBox, setHasBox] = useState(Boolean(initialAd?.hasBox));
  const [hasWarranty, setHasWarranty] = useState(Boolean(initialAd?.hasWarranty));
  const [warrantyDetails, setWarrantyDetails] = useState(initialAd?.warrantyDetails || '');
  const [description, setDescription] = useState(initialAd?.description || '');

  const [imageUrls, setImageUrls] = useState<string[]>(
    initialAd?.imageUrls?.length ? initialAd.imageUrls : initialAd?.imageUrl ? [initialAd.imageUrl] : []
  );
  const [manualUrl, setManualUrl] = useState('');

  const [freeGiveaway, setFreeGiveaway] = useState(Boolean(initialAd?.freeGiveaway));
  const [price, setPrice] = useState(initialAd ? String(initialAd.price) : '');
  const [negotiable, setNegotiable] = useState(initialAd ? initialAd.negotiable : true);
  const [city, setCity] = useState(initialAd?.city || defaultCity || 'Hyderabad');
  const [area, setArea] = useState(initialAd?.area || '');
  const [pincode, setPincode] = useState(initialAd?.pincode || '');
  const [sellerName, setSellerName] = useState(initialAd?.sellerName || defaultName);
  const [sellerPhone, setSellerPhone] = useState(initialAd?.sellerPhone || defaultPhone);
  const [hidePhone, setHidePhone] = useState(Boolean(initialAd?.hidePhone));

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (imageUrls.length + files.length > 6) {
      onNotify('You can upload up to 6 photos per ad.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const added: string[] = [];
      for (const file of files) {
        const compressed = await compressAttachedImage(file);
        const uploaded = await uploadClassifiedImage(compressed.dataUrl, file.name, compressed.mimeType);
        added.push(uploaded.ref);
      }
      setImageUrls((prev) => [...prev, ...added]);
      onNotify(`${added.length} photo${added.length > 1 ? 's' : ''} added.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleAddManualUrl = () => {
    const clean = manualUrl.trim();
    if (!clean) return;
    if (imageUrls.length >= 6) {
      onNotify('Maximum 6 photos allowed.');
      return;
    }
    setImageUrls((prev) => [...prev, clean]);
    setManualUrl('');
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      onNotify('Please enter a clear ad title.');
      setStep(2);
      return;
    }
    if (!city.trim()) {
      onNotify('Please enter your city.');
      setStep(4);
      return;
    }
    const numericPrice = freeGiveaway ? 0 : Math.max(0, Number(price) || 0);
    setSaving(true);
    try {
      const payload = {
        category,
        subCategory: subCategory.trim(),
        title: title.trim(),
        brand: brand.trim(),
        conditionGrade,
        purchaseYear: purchaseYear ? Number(purchaseYear) : null,
        itemAge: itemAge.trim(),
        hasBill,
        hasBox,
        hasWarranty,
        warrantyDetails: warrantyDetails.trim(),
        description: description.trim() || `${conditionGrade} ${title.trim()} available for local pickup.`,
        price: numericPrice,
        negotiable: !freeGiveaway && negotiable,
        freeGiveaway,
        city: city.trim(),
        area: area.trim(),
        pincode: pincode.trim(),
        sellerName: sellerName.trim() || defaultName || 'Member',
        sellerPhone: sellerPhone.trim(),
        hidePhone,
        imageUrls,
        imageUrl: imageUrls[0] || '',
      };
      const saved = isEdit && initialAd
        ? await updateClassifiedAd(initialAd.listingId, payload)
        : await createClassifiedAd(payload);
      onSuccess(saved, isEdit);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save your ad.');
    } finally {
      setSaving(false);
    }
  };

  const steps = [
    { num: 1, label: 'Category' },
    { num: 2, label: 'Details' },
    { num: 3, label: 'Photos' },
    { num: 4, label: 'Price & Location' },
  ] as const;

  return (
    <div className="bg-white rounded-2xl border border-[#E5DED3] shadow-sm overflow-hidden max-w-4xl mx-auto">
      {/* Header */}
      <div className="px-5 sm:px-7 py-5 bg-gradient-to-r from-[#0F766E] to-[#115E59] text-white flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-teal-100 font-semibold">
            D-Zone ReUse Free Listing
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-0.5">
            {isEdit ? 'Edit Your Pre-Owned Ad' : 'Post a Free Ad in 60 Seconds'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer transition-colors"
        >
          Cancel
        </button>
      </div>

      {/* Stepper */}
      <div className="px-5 sm:px-7 py-3.5 bg-[#F8F6F1] border-b border-[#E8E2D8] grid grid-cols-4 gap-2">
        {steps.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex items-center gap-2 text-left rounded-lg px-2 py-1.5 transition-colors cursor-pointer ${
                active ? 'bg-white shadow-xs border border-[#0F766E]/40' : 'hover:bg-white/60'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                  done
                    ? 'bg-[#0F766E] text-white'
                    : active
                      ? 'bg-[#171514] text-white'
                      : 'bg-[#E5DED3] text-[#57524C]'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : s.num}
              </span>
              <span className={`text-xs font-semibold truncate hidden sm:inline ${active ? 'text-[#171514]' : 'text-[#6A625A]'}`}>
                {s.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-5 sm:p-7 space-y-6">
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#171514]">What are you selling or giving away?</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CLASSIFIED_CATEGORIES.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#0F766E] bg-[#F0FDFA] ring-2 ring-[#0F766E]/20'
                        : 'border-[#E5DED3] bg-[#FAF9F7] hover:border-[#0F766E]/50'
                    }`}
                  >
                    <p className={`text-sm font-semibold ${selected ? 'text-[#0F766E]' : 'text-[#171514]'}`}>
                      {cat}
                    </p>
                    <p className="text-[11px] text-[#6A625A] mt-1 line-clamp-2">
                      {SUBCAT_HINTS[cat]}
                    </p>
                  </button>
                );
              })}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                Sub-category (optional)
              </label>
              <input
                type="text"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                placeholder={SUBCAT_HINTS[category] || 'e.g. Smartphone, Sofa, Bicycle'}
                className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Ad Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={140}
                  placeholder="e.g. iPhone 13 128GB Blue — Excellent Condition with Box"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Brand / Make
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Apple, Samsung, Royal Enfield, IKEA"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Condition Grade
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CLASSIFIED_CONDITIONS.map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setConditionGrade(cond)}
                      className={`h-9 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        conditionGrade === cond
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-[#FAF9F7] text-[#4A453F] border-[#E5DED3] hover:border-[#0F766E]'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Purchase Year
                </label>
                <input
                  type="number"
                  value={purchaseYear}
                  onChange={(e) => setPurchaseYear(e.target.value)}
                  placeholder="e.g. 2024"
                  min={1990}
                  max={2027}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Usage Age
                </label>
                <input
                  type="text"
                  value={itemAge}
                  onChange={(e) => setItemAge(e.target.value)}
                  placeholder="e.g. 8 months old, 2 years old"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              {[
                { label: 'Original Bill Available', checked: hasBill, set: setHasBill },
                { label: 'Original Box Included', checked: hasBox, set: setHasBox },
                { label: 'Under Warranty', checked: hasWarranty, set: setHasWarranty },
              ].map((item) => (
                <label
                  key={item.label}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    item.checked ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]' : 'bg-[#FAF9F7] border-[#E5DED3] text-[#4A453F]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="accent-[#0F766E]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            {hasWarranty && (
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Warranty Details
                </label>
                <input
                  type="text"
                  value={warrantyDetails}
                  onChange={(e) => setWarrantyDetails(e.target.value)}
                  placeholder="e.g. Brand warranty valid till Oct 2027"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                Honest Description &amp; Reason for Selling
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mention specs, condition, accessories included, scratches/defects if any, and preferred pickup timings..."
                className="w-full p-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#171514]">Upload Real Photos (up to 6)</h3>
                <p className="text-xs text-[#6A625A]">Ads with clear real photos get up to 4x more buyer chats.</p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer transition-colors">
                {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                <span>{uploadingPhoto ? 'Uploading...' : 'Add Photos'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploadingPhoto || imageUrls.length >= 6}
                  onChange={handlePhotoFiles}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="Or paste an image URL..."
                className="flex-1 h-10 px-3 rounded-xl border border-[#DDD6CB] bg-white text-xs focus:outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={handleAddManualUrl}
                className="px-3.5 h-10 rounded-xl border border-[#0F766E] text-[#0F766E] text-xs font-semibold hover:bg-[#F0FDFA] cursor-pointer"
              >
                Add URL
              </button>
            </div>

            {imageUrls.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#D8D0C3] bg-[#FAF9F7] py-12 px-4 text-center">
                <ImagePlus className="w-8 h-8 mx-auto text-[#8B8379] mb-2" />
                <p className="text-sm font-semibold text-[#3F3A34]">No photos attached yet</p>
                <p className="text-xs text-[#6A625A] mt-1">
                  First photo becomes your ad cover. You can still publish without a photo and add later.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {imageUrls.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative group rounded-xl overflow-hidden border border-[#E5DED3] aspect-[4/3] bg-[#F5F2EC]">
                    <ClassifiedImage src={url} alt={`Listing photo ${idx + 1}`} className="w-full h-full object-cover" />
                    {idx === 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0F766E] text-white text-[10px] font-bold">
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white inline-flex items-center justify-center hover:bg-red-600 cursor-pointer"
                      aria-label="Remove photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#0F766E] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Free Giveaway Mode
                </p>
                <p className="text-xs text-[#115E59]">Give away items like books or furniture for ₹0 to someone in need.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F766E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={freeGiveaway}
                  onChange={(e) => setFreeGiveaway(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>Give for Free</span>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {!freeGiveaway && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                    Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 15000"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm font-mono font-semibold focus:outline-none focus:border-[#0F766E]"
                  />
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-[#4A453F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={negotiable}
                      onChange={(e) => setNegotiable(e.target.checked)}
                      className="accent-[#0F766E]"
                    />
                    <span>Price is negotiable (allow offers in chat)</span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0F766E]" /> City *
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Hyderabad"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Locality / Area
                </label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. Madhapur, Indiranagar"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Pincode
                </label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="e.g. 500081"
                  maxLength={10}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Your Display Name
                </label>
                <input
                  type="text"
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">
                  Contact Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={sellerPhone}
                  onChange={(e) => setSellerPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                />
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-[#4A453F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hidePhone}
                    onChange={(e) => setHidePhone(e.target.checked)}
                    className="accent-[#0F766E]"
                  />
                  <span>Hide my phone number (chat only)</span>
                </label>
              </div>
            </div>

            {/* Live Preview Card */}
            <div className="rounded-xl border border-[#E5DED3] bg-[#FAF9F7] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A625A] mb-2">
                Ad Preview
              </p>
              <div className="flex gap-3.5 items-center">
                <div className="w-24 h-20 rounded-lg overflow-hidden bg-[#ECE7DD] shrink-0">
                  <ClassifiedImage src={imageUrls[0]} alt="Preview" className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[#171514]">
                    {freeGiveaway ? 'FREE GIVEAWAY' : formatINR(Number(price) || 0)}
                    {!freeGiveaway && negotiable && (
                      <span className="ml-2 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                        Negotiable
                      </span>
                    )}
                  </p>
                  <p className="text-sm font-semibold text-[#3F3A34] truncate">{title || 'Your ad title'}</p>
                  <p className="text-xs text-[#6A625A]">
                    {conditionGrade} · {area ? `${area}, ` : ''}{city || 'City'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-[#EFEAE1] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
            className="h-10 px-4 rounded-xl border border-[#DDD6CB] bg-white text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 2 && !title.trim()) {
                  onNotify('Please add an ad title to continue.');
                  return;
                }
                setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4);
              }}
              className="h-10 px-5 rounded-xl bg-[#171514] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              Next Step <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handlePublish}
              className="h-10 px-6 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>{isEdit ? 'Save Changes' : 'Publish Free Ad'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
