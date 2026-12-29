import {
  Check,
  CreditCard,
  Edit3,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  deleteSavedAddress,
  deleteSavedCard,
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
import { detectBrowserGps } from '../lib/geoDispatchClient';

interface SavedAddressesAndCardsPanelProps {
  defaultName?: string;
  defaultPhone?: string;
  onNotify: (msg: string) => void;
}

export function SavedAddressesAndCardsPanel({
  defaultName = '',
  defaultPhone = '',
  onNotify,
}: SavedAddressesAndCardsPanelProps) {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [loading, setLoading] = useState(true);

  // Address form state
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | undefined>();
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState(defaultName);
  const [addrPhone, setAddrPhone] = useState(defaultPhone);
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrDefault, setAddrDefault] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);

  // Card form state (masked metadata ONLY — never stores full PAN or CVV)
  const [showCardForm, setShowCardForm] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | undefined>();
  const [cardLabel, setCardLabel] = useState('');
  const [cardHolder, setCardHolder] = useState(defaultName);
  const [cardNumberInput, setCardNumberInput] = useState('');
  const [cardBrandEdit, setCardBrandEdit] = useState('Card');
  const [cardLast4Edit, setCardLast4Edit] = useState('');
  const [cardExpMonth, setCardExpMonth] = useState('12');
  const [cardExpYear, setCardExpYear] = useState('2029');
  const [cardDefault, setCardDefault] = useState(false);
  const [savingCard, setSavingCard] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    const [aList, cList] = await Promise.all([
      fetchSavedAddresses(),
      fetchSavedCards(),
    ]);
    setAddresses(aList);
    setCards(cList);
    setLoading(false);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openNewAddr = () => {
    setEditingAddrId(undefined);
    setAddrLabel('Home');
    setAddrName(defaultName);
    setAddrPhone(defaultPhone);
    setAddrLine('');
    setAddrCity('');
    setAddrPin('');
    setAddrDefault(addresses.length === 0);
    setShowAddrForm(true);
  };

  const openEditAddr = (a: SavedAddress) => {
    setEditingAddrId(a.addressId);
    setAddrLabel(a.label || 'Home');
    setAddrName(a.recipientName || defaultName);
    setAddrPhone(a.phone || defaultPhone);
    setAddrLine(a.addressLine || '');
    setAddrCity(a.city || '');
    setAddrPin(a.postalCode || '');
    setAddrDefault(isAddressDefault(a));
    setShowAddrForm(true);
  };

  const handleSaveAddr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addrLine.trim().length < 3 || addrCity.trim().length < 2) {
      onNotify('Enter a valid street address and city.');
      return;
    }
    setSavingAddr(true);
    try {
      await saveAddress({
        addressId: editingAddrId,
        label: addrLabel.trim() || 'Home',
        recipientName: addrName.trim(),
        phone: addrPhone.trim(),
        addressLine: addrLine.trim(),
        city: addrCity.trim(),
        postalCode: addrPin.trim(),
        isDefault: addrDefault,
      });
      setShowAddrForm(false);
      await loadAll();
      onNotify(editingAddrId ? 'Saved address updated.' : 'Address saved to My Addresses.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleAddrGps = async () => {
    setLocatingGps(true);
    try {
      const gps = await detectBrowserGps();
      if (gps.formattedAddress || gps.areaName) {
        setAddrLine(gps.areaName || gps.formattedAddress.split(',').slice(0, 2).join(', ').trim());
      }
      if (gps.city) setAddrCity(gps.city);
      if (gps.postalCode) setAddrPin(gps.postalCode);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not detect GPS location.');
    } finally {
      setLocatingGps(false);
    }
  };

  const openNewCard = () => {
    setEditingCardId(undefined);
    setCardLabel('');
    setCardHolder(defaultName);
    setCardNumberInput('');
    setCardBrandEdit('Card');
    setCardLast4Edit('');
    setCardExpMonth('12');
    setCardExpYear('2029');
    setCardDefault(cards.length === 0);
    setShowCardForm(true);
  };

  const openEditCard = (c: SavedCard) => {
    setEditingCardId(c.cardId);
    setCardLabel(c.label || `${c.brand} ••${c.last4}`);
    setCardHolder(c.cardholderName || '');
    setCardNumberInput('');
    setCardBrandEdit(c.brand || 'Card');
    setCardLast4Edit(c.last4 || '');
    setCardExpMonth(String(c.expiryMonth || 12));
    setCardExpYear(String(c.expiryYear || 2029));
    setCardDefault(isCardDefault(c));
    setShowCardForm(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    let brand = cardBrandEdit;
    let last4 = cardLast4Edit;
    if (!editingCardId) {
      const masked = extractMaskedCard(cardNumberInput);
      brand = masked.brand;
      last4 = masked.last4;
    }
    if (last4.length !== 4) {
      onNotify('Enter at least the last 4 digits of your card.');
      return;
    }
    setSavingCard(true);
    try {
      await saveCard({
        cardId: editingCardId,
        label: cardLabel.trim() || `${brand} ••${last4}`,
        cardholderName: cardHolder.trim(),
        brand,
        last4,
        expiryMonth: Number(cardExpMonth) || 12,
        expiryYear: Number(cardExpYear) || 2029,
        isDefault: cardDefault,
      });
      setCardNumberInput('');
      setShowCardForm(false);
      await loadAll();
      onNotify(editingCardId ? 'Saved card updated.' : 'Card saved securely (masked only).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save card.');
    } finally {
      setSavingCard(false);
    }
  };

  return (
    <div className="space-y-6 mt-6">
      {/* MY ADDRESSES */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#171514] inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#9E1B32]" />
              <span>My Addresses ({addresses.length})</span>
            </h3>
            <p className="text-xs text-[#6A625A] mt-0.5">
              Addresses used at checkout are automatically saved here and suggested while typing.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewAddr}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#171514] hover:bg-[#9E1B32] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Address</span>
          </button>
        </div>

        {showAddrForm && (
          <form onSubmit={handleSaveAddr} className="p-4 bg-[#FAF9F7] border border-[#E7E3DC] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#171514]">
                {editingAddrId ? 'Edit Saved Address' : 'Add New Address'}
              </span>
              <button
                type="button"
                disabled={locatingGps}
                onClick={() => void handleAddrGps()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#DCD5CA] bg-white hover:border-[#171514] cursor-pointer"
              >
                {locatingGps ? <Loader2 className="w-3 h-3 animate-spin" /> : <LocateFixed className="w-3 h-3 text-[#9E1B32]" />}
                <span>Use GPS</span>
              </button>
            </div>
            <div className="flex gap-2">
              {['Home', 'Work', 'Other'].map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setAddrLabel(lbl)}
                  className={`px-3 py-1 text-xs border cursor-pointer ${
                    addrLabel === lbl
                      ? 'bg-[#171514] text-white border-[#171514]'
                      : 'bg-white text-[#4A453F] border-[#DCD5CA]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Recipient Name"
                value={addrName}
                onChange={(e) => setAddrName(e.target.value)}
                className="min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
              />
              <input
                type="tel"
                placeholder="Phone Number"
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                className="min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Flat / Street / Area *"
              value={addrLine}
              onChange={(e) => setAddrLine(e.target.value)}
              className="w-full min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="City *"
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                className="min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
              />
              <input
                type="text"
                placeholder="PIN Code"
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value)}
                className="min-h-[40px] px-3 text-sm font-mono bg-white border border-[#DCD5CA]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#4A453F] cursor-pointer">
              <input
                type="checkbox"
                checked={addrDefault}
                onChange={(e) => setAddrDefault(e.target.checked)}
              />
              Set as default delivery address
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={savingAddr}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171514] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingAddr ? 'Saving...' : 'Save Address'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddrForm(false)}
                className="px-4 py-2 border border-[#DCD5CA] bg-white text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="text-xs text-[#6A625A]">Loading saved addresses...</p>
        ) : addresses.length === 0 ? (
          <p className="text-xs text-[#6A625A]">No saved addresses yet. Add one or place an order to auto-save it.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {addresses.map((a) => (
              <div key={a.addressId} className="border border-[#E7E3DC] p-3.5 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#171514]">{a.label}</span>
                    {isAddressDefault(a) && (
                      <span className="text-[10px] font-semibold bg-[#ECFDF5] text-[#047857] px-1.5 py-0.5">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#171514] mt-1">
                    {a.recipientName}{a.phone ? ` · ${a.phone}` : ''}
                  </p>
                  <p className="text-xs text-[#4A453F] mt-0.5">
                    {a.addressLine}, {a.city}{a.postalCode ? ` - ${a.postalCode}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-1 border-t border-[#F3F0EA] text-[11px]">
                  <button
                    type="button"
                    onClick={() => openEditAddr(a)}
                    className="inline-flex items-center gap-1 text-[#171514] font-medium hover:text-[#9E1B32] cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSavedAddress(a.addressId);
                      await loadAll();
                      onNotify('Address deleted.');
                    }}
                    className="inline-flex items-center gap-1 text-[#9E1B32] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MY BANK CARDS (MASKED ONLY) */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#171514] inline-flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#9E1B32]" />
              <span>My Bank Cards ({cards.length})</span>
            </h3>
            <p className="text-xs text-[#6A625A] mt-0.5 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" />
              <span>We only save brand, last 4 digits &amp; expiry — never your full card number or CVV.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={openNewCard}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#171514] hover:bg-[#9E1B32] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Card</span>
          </button>
        </div>

        {showCardForm && (
          <form onSubmit={handleSaveCard} className="p-4 bg-[#FAF9F7] border border-[#E7E3DC] space-y-3">
            <span className="text-xs font-semibold text-[#171514]">
              {editingCardId ? `Edit ${cardBrandEdit} •••• ${cardLast4Edit}` : 'Add Bank Card (Saved Masked)'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Nickname (e.g. HDFC Debit)"
                value={cardLabel}
                onChange={(e) => setCardLabel(e.target.value)}
                className="min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
              />
              <input
                type="text"
                required
                placeholder="Cardholder Name *"
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                className="min-h-[40px] px-3 text-sm bg-white border border-[#DCD5CA]"
              />
            </div>
            {!editingCardId && (
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Card Number (only brand & last 4 saved)"
                value={cardNumberInput}
                onChange={(e) => setCardNumberInput(e.target.value.replace(/[^\d\s]/g, '').slice(0, 23))}
                className="w-full min-h-[40px] px-3 text-sm font-mono bg-white border border-[#DCD5CA]"
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={12}
                required
                placeholder="Expiry MM"
                value={cardExpMonth}
                onChange={(e) => setCardExpMonth(e.target.value)}
                className="min-h-[40px] px-3 text-sm font-mono bg-white border border-[#DCD5CA]"
              />
              <input
                type="number"
                min={2024}
                max={2099}
                required
                placeholder="Expiry YYYY"
                value={cardExpYear}
                onChange={(e) => setCardExpYear(e.target.value)}
                className="min-h-[40px] px-3 text-sm font-mono bg-white border border-[#DCD5CA]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#4A453F] cursor-pointer">
              <input
                type="checkbox"
                checked={cardDefault}
                onChange={(e) => setCardDefault(e.target.checked)}
              />
              Set as default card
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={savingCard}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171514] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingCard ? 'Saving...' : 'Save Card'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCardForm(false)}
                className="px-4 py-2 border border-[#DCD5CA] bg-white text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="text-xs text-[#6A625A]">Loading saved cards...</p>
        ) : cards.length === 0 ? (
          <p className="text-xs text-[#6A625A]">No saved cards yet. Add a card or pay with Card at checkout.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cards.map((c) => (
              <div key={c.cardId} className="bg-[#171514] text-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E6DDD1]">
                    {c.brand} · {c.label || 'Bank Card'}
                  </span>
                  {isCardDefault(c) && (
                    <span className="text-[9px] font-semibold bg-[#047857] text-white px-1.5 py-0.5">
                      DEFAULT
                    </span>
                  )}
                </div>
                <p className="font-mono text-base tracking-widest">•••• •••• •••• {c.last4}</p>
                <div className="flex items-center justify-between text-[11px] text-white/75">
                  <span>{c.cardholderName || 'Card Holder'}</span>
                  <span className="font-mono">
                    {String(c.expiryMonth).padStart(2, '0')}/{c.expiryYear}
                  </span>
                </div>
                <div className="flex items-center gap-3 pt-2 border-t border-white/15 text-[11px]">
                  <button
                    type="button"
                    onClick={() => openEditCard(c)}
                    className="inline-flex items-center gap-1 text-white/90 hover:text-white cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSavedCard(c.cardId);
                      await loadAll();
                      onNotify('Saved card deleted.');
                    }}
                    className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
