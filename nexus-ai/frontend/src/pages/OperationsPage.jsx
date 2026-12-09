import { Badge, Card, KpiCard, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, useApi } from '../api';

export default function OperationsPage({ onMutate }) {
  const [prod, reloadProd] = useApi('production');
  const toast = useToast();

  const tasks = prod?.tasks || [];
  const capacity = prod?.capacity || 30;
  const extraShift = prod?.extra_shift || false;

  const toggleShift = async () => {
    try {
      const res = await api('production/shift', {});
      toast(
        res.extra_shift
          ? `Extra shift enabled — capacity boosted to ${res.capacity} units/day`
          : `Standard shift restored (${res.capacity} units/day)`,
        res.extra_shift ? 'emerald' : 'cyan'
      );
      await reloadProd();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const expedite = async (task) => {
    try {
      const res = await api(`production/${encodeURIComponent(task)}/expedite`, {});
      toast(`Expedited ${res.task} to ${res.progress}%`, 'emerald');
      await reloadProd();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          label="Daily Plant Capacity"
          value={`${capacity} units/day`}
          hint={extraShift ? 'Extra night shift active (+50% throughput)' : 'Standard single-shift schedule'}
          icon="operations"
          tone={extraShift ? 'emerald' : 'cyan'}
        />
        <KpiCard
          label="Active Stages"
          value={tasks.length}
          hint={`${tasks.filter((t) => t.progress === 100).length} completed`}
          icon="insights"
          tone="cyan"
        />
        <KpiCard
          label="Bottleneck Alerts"
          value={tasks.filter((t) => t.delayed).length}
          hint={tasks.some((t) => t.delayed) ? 'Downstream stages impacted' : 'All lines running smoothly'}
          icon="alert"
          tone={tasks.some((t) => t.delayed) ? 'rose' : 'emerald'}
        />
      </div>

      <Card
        title="Production Schedule & Gantt Timeline (17-Day Horizon)"
        subtitle="Toggle extra plant shift or expedite delayed workbays to improve order SLAs"
        icon="operations"
        action={
          <button onClick={toggleShift} className={extraShift ? 'btn-warn text-xs' : 'btn-primary text-xs'}>
            <Icon name="zap" className="w-3.5 h-3.5" />
            {extraShift ? 'Disable Extra Shift (30/day)' : 'Activate Extra Shift (45/day)'}
          </button>
        }
      >
        <div className="space-y-4">
          {tasks.map((t) => (
            <div key={t.task} className="glass-subpanel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-sm font-semibold text-white">{t.task}</span>
                  <Badge tone="slate">{t.line || 'Main Line'}</Badge>
                  <Badge tone={t.delayed ? 'rose' : t.progress === 100 ? 'emerald' : 'cyan'}>
                    {t.delayed ? 'Delayed — Downstream Impact' : t.progress === 100 ? 'Complete' : 'On Schedule'}
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono-num text-slate-300">
                    Day {t.start} → {t.start + t.days} ({t.progress}%)
                  </span>
                  {t.progress < 100 && (
                    <button onClick={() => expedite(t.task)} className="btn-secondary text-xs py-1 px-2.5">
                      {t.delayed ? 'Resolve & Expedite' : 'Advance +25%'}
                    </button>
                  )}
                </div>
              </div>

              {/* Gantt bar track */}
              <div className="relative h-6 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className="absolute top-1 bottom-1 rounded-md flex items-center px-2 text-[11px] font-medium text-slate-950 transition-all duration-500"
                  style={{
                    left: `${(t.start / 17) * 100}%`,
                    width: `${(t.days / 17) * 100}%`,
                    background: t.delayed
                      ? 'linear-gradient(90deg, #F43F5E, #FB7185)'
                      : t.progress === 100
                        ? 'linear-gradient(90deg, #10B981, #34D399)'
                        : 'linear-gradient(90deg, #00D4FF, #2DD4BF)',
                  }}
                >
                  {t.days}d ({t.progress}%)
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
