import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Badge, Card, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, formatRs, statusTone, useApi } from '../api';

export default function InventoryPage({ onMutate }) {
  const [inventory = [], reloadInv] = useApi('inventory');
  const [forecast = [], reloadForecast] = useApi('forecast');
  const [customAmount, setCustomAmount] = useState({});
  const [reorderDraft, setReorderDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const reloadAll = async () => {
    await Promise.all([reloadInv(), reloadForecast()]);
    onMutate?.();
  };

  const restock = async (material, amount) => {
    setBusy(true);
    try {
      const res = await api('inventory/restock', { material, amount: Number(amount) });
      toast(
        material === 'ALL'
          ? res.replenished?.length
            ? `Auto-replenished ${res.replenished.length} materials (${formatRs(res.cost)})`
            : 'All materials already above target levels'
          : `Restocked +${amount} ${material} (${formatRs(res.cost)})`,
        'emerald'
      );
      await reloadAll();
    } catch (e) {
      toast(e.message, 'rose');
    } finally {
      setBusy(false);
    }
  };

  const saveReorder = async (material) => {
    const val = Number(reorderDraft[material]);
    if (Number.isNaN(val) || val < 0) return;
    try {
      await api(`inventory/${encodeURIComponent(material)}`, { reorder: val }, 'PATCH');
      toast(`Updated ${material} reorder level to ${val}`, 'cyan');
      await reloadAll();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title="Inventory Control & Replenishment"
        subtitle="Real-time raw material stock levels, unit costs, and reorder thresholds"
        icon="inventory"
        action={
          <button disabled={busy} onClick={() => restock('ALL', 1)} className="btn-primary text-xs">
            <Icon name="zap" className="w-3.5 h-3.5" />
            Auto-Replenish Low Stock
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
          {inventory.map((item) => {
            const isLow = item.stock < item.reorder;
            const pct = Math.min(100, Math.round((item.stock / Math.max(1, item.reorder * 1.5)) * 100));
            return (
              <div key={item.material} className="glass-subpanel p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{item.material}</h3>
                      <p className="text-xs text-slate-400 font-mono-num">
                        {formatRs(item.unit_cost)} / unit · {item.bom_motor} per motor
                      </p>
                    </div>
                    <Badge tone={isLow ? 'amber' : 'emerald'}>
                      {isLow ? 'Low Stock' : 'Optimal'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-white font-mono-num">{item.stock}</span>
                    <span className="text-xs text-slate-400 font-mono-num">Reorder @ {item.reorder}</span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${isLow ? 'bg-amber-400' : 'bg-emerald-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      placeholder="+Qty (100)"
                      value={customAmount[item.material] ?? ''}
                      onChange={(e) => setCustomAmount({ ...customAmount, [item.material]: e.target.value })}
                      className="input-field py-1 text-xs font-mono-num w-28"
                    />
                    <button
                      disabled={busy}
                      onClick={() => restock(item.material, Number(customAmount[item.material] || 100))}
                      className="btn-secondary text-xs py-1 flex-1"
                    >
                      Restock +{customAmount[item.material] || 100}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      placeholder={`Min (${item.reorder})`}
                      value={reorderDraft[item.material] ?? ''}
                      onChange={(e) => setReorderDraft({ ...reorderDraft, [item.material]: e.target.value })}
                      className="input-field py-1 text-xs font-mono-num w-28"
                    />
                    <button
                      onClick={() => saveReorder(item.material)}
                      className="btn-ghost text-xs py-1 border border-slate-700/80 flex-1"
                    >
                      Set Reorder Min
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inventory}>
              <XAxis dataKey="material" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#07101D', borderColor: '#1E293B', borderRadius: 12 }} />
              <Legend />
              <Bar dataKey="stock" name="Current Stock" fill="#00D4FF" radius={[6, 6, 0, 0]} />
              <Bar dataKey="reorder" name="Reorder Threshold" fill="#F59E0B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card
        title="Stockout Horizon Forecast"
        subtitle="Least-squares linear regression over synthetic 6-day consumption rates"
        icon="insights"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-2.5 pr-4">Material</th>
                <th className="py-2.5 px-4">Current Stock</th>
                <th className="py-2.5 px-4">Predicted Daily Burn</th>
                <th className="py-2.5 px-4">Days Remaining</th>
                <th className="py-2.5 pl-4">Runway Status</th>
              </tr>
            </thead>
            <tbody>
              {forecast.map((f) => (
                <tr key={f.material} className="border-b border-slate-800/60 hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-white">{f.material}</td>
                  <td className="py-3 px-4 font-mono-num">{f.stock}</td>
                  <td className="py-3 px-4 font-mono-num text-cyan-300">{f.daily} / day</td>
                  <td className="py-3 px-4 font-mono-num">{f.days_left} days</td>
                  <td className="py-3 pl-4">
                    <Badge tone={statusTone(f.status)}>{f.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
