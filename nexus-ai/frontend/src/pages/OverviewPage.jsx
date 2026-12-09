import { useNavigate } from 'react-router-dom';
import Twin from '../Twin';
import { Badge, Card, EmptyState, KpiCard, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, formatRs, statusTone } from '../api';

export default function OverviewPage({ dashboard, reloadDashboard, logs }) {
  const go = useNavigate();
  const toast = useToast();

  const kpis = dashboard?.kpis || {};
  const summary = dashboard?.summary || {};
  const orders = dashboard?.orders || [];
  const low = dashboard?.low || [];

  const handleAutoReplenish = async () => {
    try {
      const res = await api('inventory/restock', { material: 'ALL', amount: 1 });
      toast(
        res.replenished?.length
          ? `Replenished ${res.replenished.length} material(s)`
          : 'All materials already stocked',
        'emerald'
      );
      reloadDashboard();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const handleRunDemo = async () => {
    try {
      await api('demo', {});
      toast('Demo scenario initialized with orders & approvals', 'cyan');
      reloadDashboard();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const budgetPct = dashboard?.budget ? Math.round((dashboard.spent / dashboard.budget) * 100) : 0;
  const invHealthPct = Math.max(0, 100 - 20 * low.length);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Orders"
          value={kpis['Orders'] ?? 0}
          hint={`${orders.filter((o) => o.status === 'Executed (simulated)').length} executed · ${orders.filter((o) => o.status === 'Awaiting approval').length} awaiting`}
          icon="orders"
          tone="cyan"
          onClick={() => go('/orders')}
        />
        <KpiCard
          label="Inventory Health"
          value={kpis['Inventory health'] ?? '100%'}
          hint={low.length ? `${low.length} material(s) below reorder` : 'All materials optimal'}
          icon="inventory"
          tone={low.length > 2 ? 'rose' : low.length > 0 ? 'amber' : 'emerald'}
          progress={invHealthPct}
          onClick={() => go('/inventory')}
        />
        <KpiCard
          label="Pending Approvals"
          value={kpis['Waiting for approval'] ?? 0}
          hint={kpis['Waiting for approval'] > 0 ? 'Click to review manager queue' : 'Approval queue is clear'}
          icon="approvals"
          tone={kpis['Waiting for approval'] > 0 ? 'amber' : 'emerald'}
          onClick={() => go('/approvals')}
        />
        <KpiCard
          label="Budget Utilized"
          value={kpis['Budget used'] ?? '0%'}
          hint={`${formatRs(summary.remaining_budget ?? 0)} remaining`}
          icon="finance"
          tone={budgetPct > 85 ? 'rose' : budgetPct > 65 ? 'amber' : 'cyan'}
          progress={budgetPct}
          onClick={() => go('/finance')}
        />
      </div>

      {/* Quick Actions Bar */}
      <div className="glass-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleRunDemo} className="btn-primary">
            <Icon name="play" className="w-3.5 h-3.5" />
            Run Demo Scenario
          </button>
          <button onClick={() => go('/orders')} className="btn-secondary">
            <Icon name="plus" className="w-4 h-4 text-cyan-400" />
            New Order &amp; What-If
          </button>
          <button onClick={handleAutoReplenish} className="btn-secondary">
            <Icon name="zap" className="w-4 h-4 text-emerald-400" />
            Auto-Replenish Low Stock
          </button>
          <button onClick={() => go('/agents')} className="btn-secondary">
            <Icon name="bot" className="w-4 h-4 text-cyan-400" />
            Ask AI Copilot
          </button>
        </div>
        <a href="/api/report.pdf" className="btn-ghost border border-slate-700/80">
          <Icon name="download" className="w-4 h-4 text-cyan-400" />
          Export PDF Report
        </a>
      </div>

      {/* 3D Digital Twin */}
      <Card
        title="Factory Digital Twin"
        subtitle="Drag to orbit, scroll to zoom, or click any facility node to open its department"
        icon="operations"
        action={
          <div className="flex items-center gap-2">
            <Badge tone={summary.avg_risk > 66 ? 'rose' : summary.avg_risk > 33 ? 'amber' : 'emerald'}>
              Avg Risk: {summary.avg_risk ?? 0}/100
            </Badge>
            <Badge tone="cyan">Capacity: {dashboard?.capacity ?? 30}/day</Badge>
          </div>
        }
      >
        <Twin go={go} dashboard={dashboard} />
      </Card>

      {/* Bottom Grid: Orders & Stock Alerts & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card
          title="Recent Orders"
          subtitle="Latest manufacturing requests"
          icon="orders"
          action={
            <button onClick={() => go('/orders')} className="text-xs text-cyan-400 hover:underline">
              View all →
            </button>
          }
        >
          {orders.length === 0 ? (
            <EmptyState
              icon="orders"
              title="No orders yet"
              description="Run the demo scenario or create a custom order to trigger the 6-agent pipeline."
              action={
                <button onClick={handleRunDemo} className="btn-primary text-xs">
                  Run Demo
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {orders.slice(-4).reverse().map((o) => (
                <div
                  key={o.id}
                  onClick={() => go('/orders')}
                  className="glass-subpanel p-3 flex items-center justify-between gap-2 cursor-pointer hover:border-cyan-500/40 transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">
                      #{o.id} {o.customer}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {o.quantity}x {o.product || 'Electric Motor Assembly'} · {o.days}d SLA
                    </div>
                  </div>
                  <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Material Watchlist"
          subtitle="Stock vs reorder thresholds"
          icon="inventory"
          action={
            <button onClick={() => go('/inventory')} className="text-xs text-cyan-400 hover:underline">
              Manage →
            </button>
          }
        >
          <div className="space-y-3">
            {dashboard?.stock &&
              Object.entries(dashboard.stock).map(([mat, qty]) => {
                const th = dashboard.reorder?.[mat] || 100;
                const pct = Math.min(100, Math.round((qty / Math.max(1, th * 1.5)) * 100));
                const isLow = qty < th;
                return (
                  <div key={mat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-medium">{mat}</span>
                      <span className="font-mono-num">
                        <span className={isLow ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>{qty}</span>
                        <span className="text-slate-500"> / {th} min</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isLow ? 'bg-amber-400' : 'bg-emerald-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </Card>

        <Card
          title="Live Agent Telemetry"
          subtitle="Real-time WebSocket event stream"
          icon="insights"
          action={
            <button onClick={() => go('/insights')} className="text-xs text-cyan-400 hover:underline">
              Full log →
            </button>
          }
        >
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400">Waiting for operations activity...</p>
            ) : (
              logs.slice(-8).reverse().map((line, i) => (
                <div key={i} className="glass-subpanel px-3 py-2 text-xs font-mono-num text-slate-300 leading-relaxed">
                  {line}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
