import { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Badge, Card, KpiCard, useToast } from '../components/UI';
import { api, formatRs, statusTone, useApi } from '../api';

export default function FinancePage({ onMutate }) {
  const [data, reloadFinance] = useApi('finance');
  const [budgetInput, setBudgetInput] = useState('');
  const [onlyUnusual, setOnlyUnusual] = useState(false);
  const toast = useToast();

  const payInvoice = async (id) => {
    try {
      await api(`finance/invoices/${id}/pay`, {});
      toast(`Invoice ${id} marked as Paid`, 'emerald');
      await reloadFinance();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const updateBudget = async (e) => {
    e.preventDefault();
    const val = Number(budgetInput);
    if (!val || val < 100000) {
      toast('Enter a valid budget >= Rs 1,00,000', 'amber');
      return;
    }
    try {
      await api('finance/budget', { budget: val });
      toast(`Updated total budget cap to ${formatRs(val)}`, 'cyan');
      setBudgetInput('');
      await reloadFinance();
      onMutate?.();
    } catch (e2) {
      toast(e2.message, 'rose');
    }
  };

  const invoices = (data?.invoices || []).filter((inv) => (!onlyUnusual ? true : inv.unusual));
  const budget = data?.budget || 10000000;
  const spent = data?.spent || 0;
  const pct = Math.min(100, Math.round((spent / budget) * 100));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard label="Annual Budget Cap" value={formatRs(budget)} icon="finance" tone="cyan" />
        <KpiCard label="Committed Spend" value={formatRs(spent)} icon="procurement" tone={pct > 85 ? 'rose' : 'amber'} progress={pct} hint={`${pct}% utilized`} />
        <KpiCard label="Available Runway" value={formatRs(data?.remaining || 0)} icon="approvals" tone="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card
          title="Monthly Procurement Spend"
          subtitle="Figures in ₹ thousands (synthetic + live December spend)"
          icon="finance"
          className="lg:col-span-8"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthly || []}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00D4FF" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#00D4FF" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#07101D', borderColor: '#1E293B', borderRadius: 12 }} />
                <Area type="monotone" dataKey="spend" stroke="#00D4FF" strokeWidth={2.5} fill="url(#spendGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Budget Controls" subtitle="Adjust authorized capital ceiling" icon="sliders" className="lg:col-span-4">
          <form onSubmit={updateBudget} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">New Budget Cap (₹)</label>
              <input
                type="number"
                min={100000}
                step={100000}
                placeholder={String(budget)}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>
            <button type="submit" className="btn-primary w-full">
              Update Budget Cap
            </button>
          </form>
          <div className="mt-4 glass-subpanel p-3 text-xs text-slate-400 leading-relaxed">
            <strong className="text-slate-200 block mb-1">Anomaly Rule:</strong>
            {data?.rule || 'Loading...'}
          </div>
        </Card>
      </div>

      <Card
        title="Invoices & Anomaly Ledger"
        subtitle="Automatic outlier detection highlights invoices exceeding 3x median"
        icon="finance"
        action={
          <button
            onClick={() => setOnlyUnusual((u) => !u)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              onlyUnusual ? 'bg-rose-500/20 border-rose-400 text-rose-200' : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            {onlyUnusual ? 'Showing Anomalies Only' : 'Filter Unusual (>3x)'}
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-2.5 pr-4">Invoice ID</th>
                <th className="py-2.5 px-4">Vendor</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Amount</th>
                <th className="py-2.5 px-4">Anomaly</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-slate-800/60 hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-mono-num text-cyan-300 font-medium">{inv.id}</td>
                  <td className="py-3 px-4 text-white">{inv.vendor}</td>
                  <td className="py-3 px-4 text-xs text-slate-400">{inv.category || 'Procurement'}</td>
                  <td className="py-3 px-4 font-mono-num text-white">{formatRs(inv.amount)}</td>
                  <td className="py-3 px-4">
                    {inv.unusual ? <Badge tone="rose">Outlier (&gt;3x)</Badge> : <Badge tone="slate">Normal</Badge>}
                  </td>
                  <td className="py-3 px-4">
                    <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                  </td>
                  <td className="py-3 pl-4 text-right">
                    {inv.status !== 'Paid' ? (
                      <button onClick={() => payInvoice(inv.id)} className="btn-success text-xs py-1 px-2.5">
                        Mark Paid
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Settled</span>
                    )}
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
