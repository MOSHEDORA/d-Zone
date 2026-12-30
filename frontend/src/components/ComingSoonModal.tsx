import React from 'react';
import { Clock, MapPin, ShieldCheck, Sparkles, X } from 'lucide-react';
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
    className={`inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${className}`}
  >
    <Clock className="w-2.5 h-2.5" />
    {label}
  </span>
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
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coming-soon-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-[#E7E3DC] shadow-2xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-br from-[#FFF8EB] via-white to-[#FFF1F3] px-6 pt-6 pb-5 border-b border-[#EFEAE2] relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 p-1.5 rounded-full text-[#6A625A] hover:bg-white/80 hover:text-[#171514] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider mb-3">
            <Sparkles className="w-3 h-3" />
            Coming Soon · {city}
          </div>

          <h2
            id="coming-soon-title"
            className="text-xl font-bold text-[#171514] tracking-tight"
          >
            {feature.displayName}
          </h2>
          <p className="mt-2 text-sm text-[#575049] leading-relaxed">
            {feature.bannerMessage ||
              `${feature.displayName} is launching soon in ${city}, Andhra Pradesh. Orders and partner activation are paused until we go live.`}
          </p>
        </div>

        <div className="px-6 py-5 space-y-4">
          {feature.description && (
            <p className="text-xs text-[#6A625A] leading-relaxed">{feature.description}</p>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DD] p-3 text-xs text-[#4A443E]">
            <MapPin className="w-4 h-4 text-[#9E1B32] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#171514]">Launch Status: Phase 1 — {city}</p>
              <p className="mt-0.5 text-[#6A625A]">
                All existing records and integrations remain safely preserved and ready for instant activation by D-Zone Admin.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            Live right now in {city}: Marketplace, Kirana / Groceries &amp; D-Zone ReUse
          </div>

          {onExploreActive && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onExploreActive('marketplace');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-[#9E1B32] hover:bg-[#FFF5F7] text-[11px] font-semibold text-[#171514] transition-colors"
              >
                Marketplace
              </button>
              <button
                type="button"
                onClick={() => {
                  onExploreActive('kirana');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-emerald-600 hover:bg-emerald-50 text-[11px] font-semibold text-[#171514] transition-colors"
              >
                Kirana
              </button>
              <button
                type="button"
                onClick={() => {
                  onExploreActive('reuse');
                  onClose();
                }}
                className="px-2.5 py-2 rounded-lg border border-[#E7E3DC] bg-white hover:border-teal-600 hover:bg-teal-50 text-[11px] font-semibold text-[#171514] transition-colors"
              >
                D-Zone ReUse
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#171514] text-white text-sm font-semibold hover:bg-[#2B2624] transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
