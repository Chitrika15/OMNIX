import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Badge, Card, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, useApi } from '../api';

export default function ProcurementPage({ onMutate }) {
  const [vendors = [], reloadVendors] = useApi('vendors');
  const [form, setForm] = useState({ name: '', price: 1.02, days: 5, reliability: 94, region: 'Pune', esg: 88 });
  const [showAdd, setShowAdd] = useState(false);
  const toast = useToast();

  const toggleVendor = async (name) => {
    try {
      const updated = await api(`vendors/${encodeURIComponent(name)}/toggle`, {});
      toast(
        `${updated.name} is now ${updated.active ? 'Online' : 'Marked Disrupted'}`,
        updated.active ? 'emerald' : 'amber'
      );
      await reloadVendors();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const addVendor = async (e) => {
    e.preventDefault();
    try {
      await api('vendors', {
        ...form,
        price: Number(form.price),
        days: Number(form.days),
        reliability: Number(form.reliability),
        esg: Number(form.esg),
      });
      toast(`Onboarded vendor ${form.name}`, 'emerald');
      setForm({ name: '', price: 1.02, days: 5, reliability: 94, region: 'Pune', esg: 88 });
      setShowAdd(false);
      await reloadVendors();
      onMutate?.();
    } catch (e2) {
      toast(e2.message, 'rose');
    }
  };

  const bestScore = vendors.filter((v) => v.active).sort((a, b) => b.score - a.score)[0]?.name;

  return (
    <div className="space-y-5">
      <Card
        title="Supplier Intelligence & Disruption Simulator"
        subtitle="Toggle vendor availability to watch the Procurement Agent dynamically reroute quotes"
        icon="procurement"
        action={
          <button onClick={() => setShowAdd((s) => !s)} className="btn-primary text-xs">
            <Icon name="plus" className="w-3.5 h-3.5" />
            {showAdd ? 'Close Form' : 'Onboard Vendor'}
          </button>
        }
      >
        {showAdd && (
          <form onSubmit={addVendor} className="glass-subpanel p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="text-xs text-slate-400 block mb-1">Vendor Name</label>
              <input
                required
                className="input-field text-xs"
                placeholder="e.g. Bharat Precision Forge"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Price Multiplier</label>
              <input
                type="number"
                step="0.01"
                min="0.6"
                max="2.5"
                className="input-field text-xs font-mono-num"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Lead Time (d)</label>
              <input
                type="number"
                min="1"
                max="60"
                className="input-field text-xs font-mono-num"
                value={form.days}
                onChange={(e) => setForm({ ...form, days: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Reliability %</label>
              <input
                type="number"
                min="10"
                max="100"
                className="input-field text-xs font-mono-num"
                value={form.reliability}
                onChange={(e) => setForm({ ...form, reliability: e.target.value })}
              />
            </div>
            <button type="submit" className="btn-success text-xs">
              Save Vendor
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {vendors.map((v) => {
            const isTop = v.name === bestScore;
            return (
              <div
                key={v.name}
                className={`glass-subpanel p-4 flex flex-col justify-between gap-3 ${
                  !v.active ? 'opacity-65 border-rose-500/30' : isTop ? 'border-cyan-500/40' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{v.name}</h3>
                      <p className="text-xs text-slate-400">{v.region} · ESG {v.esg}/100</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={v.active ? 'emerald' : 'rose'}>
                        {v.active ? 'Online' : 'Disrupted'}
                      </Badge>
                      {isTop && v.active && <Badge tone="cyan">Recommended</Badge>}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                    <div className="rounded-lg bg-slate-900/90 p-2">
                      <div className="text-[11px] text-slate-400">Price</div>
                      <div className="text-sm font-bold text-white font-mono-num">{v.price}x</div>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 p-2">
                      <div className="text-[11px] text-slate-400">Lead Time</div>
                      <div className="text-sm font-bold text-cyan-300 font-mono-num">{v.days}d</div>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 p-2">
                      <div className="text-[11px] text-slate-400">Reliability</div>
                      <div className="text-sm font-bold text-emerald-300 font-mono-num">{v.reliability}%</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span className="text-xs text-slate-400 font-mono-num">Agent Score: {v.score}</span>
                  <button
                    onClick={() => toggleVendor(v.name)}
                    className={v.active ? 'btn-warn text-xs py-1 px-2.5' : 'btn-success text-xs py-1 px-2.5'}
                  >
                    {v.active ? 'Simulate Outage' : 'Restore Vendor'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vendors}>
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#07101D', borderColor: '#1E293B', borderRadius: 12 }} />
              <Legend />
              <Bar dataKey="reliability" name="Reliability (%)" fill="#00E5B0" radius={[6, 6, 0, 0]} />
              <Bar dataKey="score" name="Composite Agent Score" fill="#00D4FF" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
