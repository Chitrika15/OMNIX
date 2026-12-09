import { useState } from 'react';
import { AgentReportCard, Badge, Card, EmptyState, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, formatRs, statusTone, useApi } from '../api';

const PRESETS = [
  { label: 'EV Motor Rush', customer: 'ABC Automotive', product: 'Electric Motor Assembly', quantity: 500, days: 30, priority: 'High', delay: 5, price_up: 15 },
  { label: 'Servo Precision', customer: 'Titan Robotics', product: 'Industrial Servo Drive', quantity: 220, days: 16, priority: 'Critical', delay: 2, price_up: 8 },
  { label: 'Inverter Mega-Batch', customer: 'VoltGrid Energy', product: 'Smart Inverter Unit', quantity: 900, days: 40, priority: 'Normal', delay: 10, price_up: 25 },
];

export default function OrdersPage({ onMutate }) {
  const [orders = [], reloadOrders] = useApi('orders');
  const [products] = useApi('products');
  const [form, setForm] = useState({
    customer: 'ABC Automotive',
    product: 'Electric Motor Assembly',
    quantity: 500,
    days: 30,
    priority: 'High',
    notes: '',
    delay: 5,
    price_up: 15,
    capacity_override: '',
  });
  const [whatIfReports, setWhatIfReports] = useState(null);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const productNames = products ? Object.keys(products) : ['Electric Motor Assembly'];
  const activeSpec = products?.[form.product];

  const handleRunOrder = async (existingId) => {
    setBusy(true);
    try {
      let id = existingId;
      if (!id) {
        const created = await api('orders', {
          customer: form.customer,
          product: form.product,
          quantity: Number(form.quantity),
          days: Number(form.days),
          priority: form.priority,
          notes: form.notes,
        });
        id = created.id;
      }
      const analyzed = await api(`orders/${id}/analyze`, {});
      setWhatIfReports(null);
      setSelectedOrderId(analyzed.id);
      await reloadOrders();
      onMutate?.();
      toast(`Order #${analyzed.id} analyzed — 5 approvals created`, 'emerald');
    } catch (e) {
      toast(e.message, 'rose');
    } finally {
      setBusy(false);
    }
  };

  const handleWhatIf = async () => {
    setBusy(true);
    try {
      const payload = {
        customer: form.customer,
        product: form.product,
        quantity: Number(form.quantity),
        days: Number(form.days),
        delay: Number(form.delay),
        price_up: Number(form.price_up),
        capacity_override: form.capacity_override ? Number(form.capacity_override) : null,
      };
      const reps = await api('simulation/what-if', payload);
      setWhatIfReports(reps);
      toast('What-If simulation computed (not saved)', 'cyan');
    } catch (e) {
      toast(e.message, 'rose');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async (id) => {
    try {
      await api(`orders/${id}`, undefined, 'DELETE');
      if (selectedOrderId === id) setSelectedOrderId(null);
      await reloadOrders();
      onMutate?.();
      toast(`Order #${id} cancelled`, 'amber');
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders.at(-1);
  const displayReports = whatIfReports || selectedOrder?.reports || [];
  const orchestrator = displayReports.at(-1);

  return (
    <div className="space-y-5">
      {/* Builder + What-If Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          title="Order & Multi-Agent Simulator"
          subtitle="Configure a manufacturing order or stress-test disruptions before committing"
          icon="orders"
          className="xl:col-span-7"
          action={
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => setForm((f) => ({ ...f, ...p }))}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-200 transition"
                >
                  {p.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Customer</label>
              <input
                className="input-field"
                value={form.customer}
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Product SKU</label>
              <select
                className="input-field"
                value={form.product}
                onChange={(e) => setForm({ ...form, product: e.target.value })}
              >
                {productNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Quantity (units)</label>
              <input
                type="number"
                min={1}
                className="input-field font-mono-num"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Delivery SLA (days)</label>
              <input
                type="number"
                min={1}
                className="input-field font-mono-num"
                value={form.days}
                onChange={(e) => setForm({ ...form, days: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Priority</label>
              <select
                className="input-field"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Order Notes (optional)</label>
              <input
                className="input-field"
                placeholder="Special packaging or QA notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>

          {activeSpec && (
            <div className="mt-4 glass-subpanel p-3">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-cyan-300">
                  BOM Preview · {activeSpec.sku}
                </span>
                <span className="text-slate-400">{activeSpec.description}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(activeSpec.bom).map(([mat, perUnit]) => (
                  <span
                    key={mat}
                    className="text-xs px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-300"
                  >
                    {mat}: <b className="text-white font-mono-num">{perUnit * Number(form.quantity || 0)}</b> units
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* What-if Stress Sliders */}
          <div className="mt-4 pt-4 border-t border-slate-800/80">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              <Icon name="sliders" className="w-3.5 h-3.5 text-cyan-400" />
              What-If Disruption Parameters (for simulation)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Supplier Delay</span>
                  <span className="font-mono-num text-cyan-300">+{form.delay} days</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={form.delay}
                  onChange={(e) => setForm({ ...form, delay: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Price Inflation</span>
                  <span className="font-mono-num text-amber-300">+{form.price_up}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={form.price_up}
                  onChange={(e) => setForm({ ...form, price_up: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Capacity Override (u/day)</label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  placeholder="Default plant rate"
                  className="input-field py-1 text-xs font-mono-num"
                  value={form.capacity_override}
                  onChange={(e) => setForm({ ...form, capacity_override: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button disabled={busy} onClick={() => handleRunOrder()} className="btn-primary">
              <Icon name="zap" className="w-4 h-4" />
              Create &amp; Run AI Analysis
            </button>
            <button disabled={busy} onClick={handleWhatIf} className="btn-secondary">
              <Icon name="sliders" className="w-4 h-4 text-cyan-400" />
              Simulate What-If Only
            </button>
          </div>
        </Card>

        {/* Order Pipeline */}
        <Card
          title="Order Pipeline"
          subtitle={`${orders.length} order(s) in system`}
          icon="orders"
          className="xl:col-span-5"
        >
          {orders.length === 0 ? (
            <EmptyState
              icon="orders"
              title="No orders created yet"
              description="Submit an order on the left to kick off the 6-agent feasibility and procurement pipeline."
            />
          ) : (
            <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
              {orders.slice().reverse().map((o) => {
                const isSelected = selectedOrder?.id === o.id && !whatIfReports;
                return (
                  <div
                    key={o.id}
                    onClick={() => {
                      setWhatIfReports(null);
                      setSelectedOrderId(o.id);
                    }}
                    className={`glass-subpanel p-3.5 cursor-pointer transition ${
                      isSelected ? 'border-cyan-400 bg-cyan-500/5' : 'hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-white">
                            #{o.id} {o.customer}
                          </span>
                          <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                          {o.priority === 'Critical' && <Badge tone="rose">Critical</Badge>}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {o.quantity}x {o.product || 'Electric Motor Assembly'} · {o.days}d SLA
                          {o.created_at ? ` · ${o.created_at}` : ''}
                        </p>
                        {o.po && <p className="text-xs font-mono-num text-emerald-300 mt-1">{o.po}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {['New', 'Changes requested'].includes(o.status) && (
                          <button
                            onClick={() => handleRunOrder(o.id)}
                            className="btn-secondary text-xs py-1 px-2.5"
                          >
                            Re-analyze
                          </button>
                        )}
                        {o.status !== 'Executed (simulated)' && (
                          <button
                            onClick={() => handleDeleteOrder(o.id)}
                            title="Cancel order"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                          >
                            <Icon name="trash" className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Analysis Output */}
      {displayReports.length > 0 && (
        <Card
          title={
            whatIfReports
              ? 'What-If Simulation Results (Unsaved Sandbox)'
              : `Agent Analysis — Order #${selectedOrder?.id} (${selectedOrder?.customer})`
          }
          subtitle={orchestrator?.found}
          icon="bot"
          action={
            orchestrator && (
              <div className="flex items-center gap-2">
                {whatIfReports && <Badge tone="amber">Preview Only</Badge>}
                <Badge tone={orchestrator.feasible ? 'emerald' : 'rose'}>
                  {orchestrator.feasible ? 'Feasible Plan' : 'Risk / Constraint Flagged'}
                </Badge>
                <Badge tone="cyan">Total: {formatRs(orchestrator.cost)}</Badge>
              </div>
            )
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {displayReports.map((r, i) => (
              <AgentReportCard key={r.agent} report={r} index={i} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
