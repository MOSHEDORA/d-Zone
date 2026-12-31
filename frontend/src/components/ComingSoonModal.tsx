import React from 'react';
import { Link2, Lock, MapPin, ShieldCheck, X } from 'lucide-react';
import type { VerticalFeatureConfig } from '../lib/featureClient';

interface ComingSoonModalProps {
  feature: VerticalFeatureConfig | null;
  onClose: () => void;
  onExploreActive?: (target: 'marketplace' | 'kirana' | 'reuse') => void;
}

export const ComingSoonBadge: React.FC<{ label?: string; className?: string }> = ({
  label = 'Coming Soon',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#92400E] text-[#FFF7ED] border border-[#FCD34D] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-[0_2px_10px_-2px_rgba(217,119,6,0.55)] ring-1 ring-[#F59E0B]/40 ${className}`}
  >
    <Lock className="w-2.5 h-2.5 shrink-0" />
    {label}
  </span>
);

/** Subtle metallic diagonal chain accent used on locked Coming Soon tabs/cards. */
export const LockedChainOverlay: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 120 40"
    preserveAspectRatio="none"
    className={`pointer-events-none select-none ${className}`}
  >
    <g fill="none" stroke="rgba(146, 64, 14, 0.28)" strokeWidth="2.2">
      <ellipse cx="14" cy="20" rx="10" ry="5" transform="rotate(-14 14 20)" />
      <ellipse cx="32" cy="18" rx="10" ry="5" transform="rotate(14 32 18)" />
      <ellipse cx="50" cy="20" rx="10" ry="5" transform="rotate(-14 50 20)" />
      <ellipse cx="68" cy="18" rx="10" ry="5" transform="rotate(14 68 18)" />
      <ellipse cx="86" cy="20" rx="10" ry="5" transform="rotate(-14 86 20)" />
      <ellipse cx="104" cy="18" rx="10" ry="5" transform="rotate(14 104 18)" />
    </g>
  </svg>
);

export const ComingSoonModal: React.FC<ComingSoonModalProps> = ({
  feature,
  onClose,
  onExploreActive,
}) => {
  if (!feature) return null;

  const city = feature.launchCity || 'Kakinada';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coming-soon-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border-2 border-[#D97706]/60 shadow-2xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-br from-[#FFF3C4] via-[#FFF8EB] to-[#FCE8EE] px-6 pt-6 pb-5 border-b border-[#F59E0B]/40 relative overflow-hidden">
          <LockedChainOverlay className="absolute -bottom-1 inset-x-0 w-full h-10 opacity-70" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 z-10 p-1.5 rounded-full text-[#6A625A] hover:bg-white/80 hover:text-[#171514] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 flex items-center gap-2 mb-3">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#B45309] to-[#D97706] text-[#FFFBEB] border border-[#FCD34D] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-sm">
              <Lock className="w-3 h-3" />
              Locked · Coming Soon · {city}
              <Link2 className="w-3 h-3 opacity-85" />
            </div>
          </div>

          <h2
            id="coming-soon-title"
            className="relative z-10 text-xl font-bold text-[#271215] tracking-tight"
          >
            {feature.displayName}
          </h2>
          <p className="relative z-10 mt-2 text-sm text-[#575049] leading-relaxed">
            {feature.bannerMessage ||
              `${feature.displayName} is launching soon in ${city}, Andhra Pradesh. Orders and partner activation are paused until we go live.`}
          </p>
        </div>

        <div className="px-6 py-5 space-y-4">
          {feature.description && (
            <p className="text-xs text-[#6A625A] leading-relaxed">{feature.description}</p>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DD] p-3 text-xs text-[#4A443E]">
            <MapPin className="w-4 h-4 text-[#A6153A] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#271215]">Launch Status: Phase 1 — {city}</p>
              <p className="mt-0.5 text-[#6A625A]">
                All existing records and integrations remain safely preserved and ready for instant activation by D-Zone Admin.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            Live right now in {city}: Marketplace, Kirana, D-Zone ReUse &amp; Care Hub
          </div>

          {onExploreActive && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onExploreActive('marketplace');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-[#A6153A] hover:bg-[#FFF5F7] text-[11px] font-semibold text-[#271215] transition-colors"
              >
                Marketplace
              </button>
              <button
                type="button"
                onClick={() => {
                  onExploreActive('kirana');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-emerald-600 hover:bg-emerald-50 text-[11px] font-semibold text-[#271215] transition-colors"
              >
                Kirana
              </button>
              <button
                type="button"
                onClick={() => {
                  onExploreActive('reuse');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-teal-600 hover:bg-teal-50 text-[11px] font-semibold text-[#271215] transition-colors"
              >
                D-Zone ReUse
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#271215] text-white text-sm font-semibold hover:bg-[#3A1B1F] transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
