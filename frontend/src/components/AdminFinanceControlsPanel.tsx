import React, { useEffect, useState } from 'react';
import { AlertTriangle, Percent, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { getAuthToken } from '../lib/firebase';
import { formatINR } from '../lib/format';

interface CommissionRule {
  ruleId: string;
  scopeType: 'default' | 'category' | 'seller';
  scopeValue: string;
  commissionRate: number;
  active: boolean;
  notes: string;
  updatedByEmail: string;
}

interface ReconciliationSummary {
  totalCapturedInr: number;
  totalRefundedInr: number;
  netCapturedInr: number;
  totalOrderGmvInr: number;
  totalPlatformFeesInr: number;
  totalSellerNetInr: number;
  totalSettledPayoutsInr: number;
  pendingPayoutsInr: number;
  unlinkedPaidTransactions: number;
  settlementNotice: string;
}

interface AuditEntry {
  auditId: string;
  eventType: string;
  actorEmail: string;
  referenceId: string;
  amountInr: number;
  status: string;
  summary: string;
  createdAt: string;
}

export const AdminFinanceControlsPanel: React.FC<{
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}> = ({ onNotify }) => {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [fallbackRate, setFallbackRate] = useState(0.08);
  const [recon, setRecon] = useState<ReconciliationSummary | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const [scopeType, setScopeType] = useState<'default' | 'category' | 'seller'>('category');
  const [scopeValue, setScopeValue] = useState('Groceries & Essentials');
  const [ratePercent, setRatePercent] = useState('5');
  const [notes, setNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };
      const [cRes, rRes, aRes] = await Promise.all([
        fetch('/api/finance/commissions', { headers }),
        fetch('/api/finance/reconciliation', { headers }),
        fetch('/api/finance/audit-log', { headers }),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setRules(cData.rules || []);
        setFallbackRate(typeof cData.defaultFallbackRate === 'number' ? cData.defaultFallbackRate : 0.08);
      }
      if (rRes.ok) setRecon(await rRes.json());
      if (aRes.ok) {
        const aData = await aRes.json();
        setAudit((aData.entries || []).slice(0, 15));
      }
    } catch {
      onNotify?.('Failed to load finance controls.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const pct = parseFloat(ratePercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
      onNotify?.('Commission rate must be between 0% and 50%.', 'error');
      return;
    }
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/finance/commissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          scopeType,
          scopeValue: scopeType === 'default' ? 'global' : scopeValue.trim(),
          commissionRate: pct / 100,
          active: true,
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save commission rule.');
      onNotify?.('Commission rule saved and logged to financial audit trail.', 'success');
      setNotes('');
      await loadAll();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/finance/commissions/${encodeURIComponent(ruleId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Delete failed.');
      onNotify?.('Commission rule removed.', 'info');
      await loadAll();
    } catch {
      onNotify?.('Could not delete rule.', 'error');
    }
  };

  return (
    <div className="space-y-4 mt-5">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <div>
          <p className="font-bold">Marketplace Settlement Compliance Notice</p>
          <p className="mt-0.5 leading-relaxed">
            {recon?.settlementNotice ||
              'Multi-seller payouts require Razorpay Route (or approved marketplace nodal/escrow settlement). Do not collect and redistribute seller funds via a personal bank account.'}
          </p>
        </div>
      </div>

      {recon && (
        <div className="bg-white border border-[#E7E3DC] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-bold text-[#171514]">Payment &amp; Order Reconciliation</h4>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E3DC] text-xs font-medium hover:bg-[#FAF9F7]"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#FAF9F7] border border-[#EAE5DD]">
              <p className="text-[#6A625A]">Gateway Captured</p>
              <p className="text-base font-bold text-[#171514] font-mono mt-0.5">{formatINR(recon.totalCapturedInr)}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#FAF9F7] border border-[#EAE5DD]">
              <p className="text-[#6A625A]">Refunded</p>
              <p className="text-base font-bold text-rose-700 font-mono mt-0.5">{formatINR(recon.totalRefundedInr)}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#FAF9F7] border border-[#EAE5DD]">
              <p className="text-[#6A625A]">Order GMV (Active)</p>
              <p className="text-base font-bold text-[#171514] font-mono mt-0.5">{formatINR(recon.totalOrderGmvInr)}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#FAF9F7] border border-[#EAE5DD]">
              <p className="text-[#6A625A]">Platform Fees</p>
              <p className="text-base font-bold text-emerald-700 font-mono mt-0.5">{formatINR(recon.totalPlatformFeesInr)}</p>
            </div>
          </div>
          {recon.unlinkedPaidTransactions > 0 && (
            <p className="text-xs text-amber-800 mt-2.5 font-medium">
              {recon.unlinkedPaidTransactions} captured payment(s) are not yet linked to order references — review in recent audit log.
            </p>
          )}
        </div>
      )}

      <div className="bg-white border border-[#E7E3DC] rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Percent className="w-4 h-4 text-[#9E1B32]" />
          <h4 className="text-sm font-bold text-[#171514]">
            Configurable Commission Rules (Current fallback: {(fallbackRate * 100).toFixed(1)}%)
          </h4>
        </div>

        <form onSubmit={handleSaveRule} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
          <select
            value={scopeType}
            onChange={(e) => setScopeType(e.target.value as 'default' | 'category' | 'seller')}
            className="px-2.5 py-1.5 text-xs border border-[#DED8CE] rounded-lg bg-white"
          >
            <option value="default">Global Default</option>
            <option value="category">Category Override</option>
            <option value="seller">Seller ID Override</option>
          </select>
          <input
            type="text"
            disabled={scopeType === 'default'}
            value={scopeType === 'default' ? 'global' : scopeValue}
            onChange={(e) => setScopeValue(e.target.value)}
            placeholder={scopeType === 'seller' ? 'Seller UID' : 'Category name'}
            className="px-2.5 py-1.5 text-xs border border-[#DED8CE] rounded-lg disabled:bg-[#FAF9F7]"
          />
          <input
            type="number"
            step="0.1"
            min="0"
            max="50"
            value={ratePercent}
            onChange={(e) => setRatePercent(e.target.value)}
            placeholder="Fee %"
            className="px-2.5 py-1.5 text-xs border border-[#DED8CE] rounded-lg"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note"
            className="px-2.5 py-1.5 text-xs border border-[#DED8CE] rounded-lg"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#171514] text-white text-xs font-semibold hover:bg-[#2B2624]"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Rule
          </button>
        </form>

        {rules.length > 0 && (
          <div className="divide-y divide-[#EFEAE2] border border-[#EFEAE2] rounded-lg overflow-hidden">
            {rules.map((r) => (
              <div key={r.ruleId} className="px-3 py-2 flex items-center justify-between text-xs bg-white">
                <div>
                  <span className="font-bold uppercase text-[10px] text-[#6A625A] mr-2">{r.scopeType}</span>
                  <span className="font-semibold text-[#171514]">{r.scopeValue}</span>
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-mono font-bold">
                    {(r.commissionRate * 100).toFixed(2)}%
                  </span>
                  {r.notes && <span className="ml-2 text-[#6A625A]">— {r.notes}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(r.ruleId)}
                  className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                  aria-label="Delete commission rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {audit.length > 0 && (
        <div className="bg-white border border-[#E7E3DC] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-[#171514]">Recent Financial Audit Trail</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-[#6A625A] border-b border-[#EFEAE2]">
                <tr>
                  <th className="py-1.5 pr-2">Event</th>
                  <th className="py-1.5 pr-2">Ref</th>
                  <th className="py-1.5 pr-2">Amount</th>
                  <th className="py-1.5 pr-2">Status</th>
                  <th className="py-1.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F0EA]">
                {audit.map((a) => (
                  <tr key={a.auditId}>
                    <td className="py-1.5 pr-2 font-mono">{a.eventType}</td>
                    <td className="py-1.5 pr-2 font-mono text-[#6A625A]">{a.referenceId}</td>
                    <td className="py-1.5 pr-2 font-mono">{a.amountInr > 0 ? formatINR(a.amountInr) : '—'}</td>
                    <td className="py-1.5 pr-2 font-semibold">{a.status}</td>
                    <td className="py-1.5 text-[#575049]">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
