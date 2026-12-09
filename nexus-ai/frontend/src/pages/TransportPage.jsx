import { motion } from 'framer-motion';
import { Badge, Card, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, formatRs, statusTone, useApi } from '../api';

export default function TransportPage({ onMutate }) {
  const [fleet = [], reloadFleet] = useApi('transport');
  const toast = useToast();

  const handleAction = async (vehicle, kind) => {
    try {
      const updated = await api(`transport/${encodeURIComponent(vehicle)}/action/${kind}`, {});
      toast(`${updated.vehicle}: ${updated.status} (${updated.progress}%)`, updated.status === 'Delayed' ? 'amber' : 'emerald');
      await reloadFleet();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title="Fleet & Corridor Telemetry"
        subtitle="Simulated live GPS route tracking with interactive delay resolution"
        icon="transport"
        action={
          <Badge tone="cyan">
            {fleet.filter((f) => f.status === 'Delivered').length}/{fleet.length} Completed
          </Badge>
        }
      >
        <div className="space-y-4">
          {fleet.map((s) => {
            const isDelayed = s.status === 'Delayed';
            const isDone = s.status === 'Delivered';
            const strokeColor = isDelayed ? '#F43F5E' : isDone ? '#10B981' : '#00D4FF';

            return (
              <div key={s.vehicle} className="glass-subpanel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-semibold text-white font-mono-num">{s.vehicle}</span>
                      <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                      <span className="text-xs text-slate-400">Driver: {s.driver || 'Assigned'}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Cargo: <span className="text-slate-200">{s.cargo || 'Industrial Batch'}</span> · Route:{' '}
                      <span className="text-cyan-300">{s.route.join(' → ')}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <div className="text-xs text-slate-400">ETA</div>
                      <div className="text-sm font-semibold text-white font-mono-num">{s.eta}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Freight Cost</div>
                      <div className="text-sm font-semibold text-emerald-300 font-mono-num">{formatRs(s.cost)}</div>
                    </div>
                  </div>
                </div>

                {/* Animated Route SVG */}
                <div className="my-2 px-2">
                  <svg viewBox="0 0 600 62" className="w-full max-w-2xl">
                    <line x1="36" y1="22" x2="564" y2="22" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
                    <motion.line
                      x1="36"
                      y1="22"
                      stroke={strokeColor}
                      strokeWidth="4"
                      strokeLinecap="round"
                      initial={{ x2: 36 }}
                      animate={{ x2: 36 + (528 * s.progress) / 100 }}
                      transition={{ duration: 0.6 }}
                    />
                    {s.route.map((stop, idx) => {
                      const cx = 36 + (idx * 528) / Math.max(1, s.route.length - 1);
                      const reached = s.progress >= (idx * 100) / Math.max(1, s.route.length - 1);
                      return (
                        <g key={stop}>
                          <circle cx={cx} cy="22" r="6" fill={reached ? strokeColor : '#0F172A'} stroke={strokeColor} strokeWidth="2" />
                          <text x={cx} y="48" fill="#CBD5E1" fontSize="11" textAnchor="middle">
                            {stop}
                          </text>
                        </g>
                      );
                    })}
                    <motion.circle
                      cy="22"
                      r="8"
                      fill={strokeColor}
                      stroke="#050B14"
                      strokeWidth="2.5"
                      initial={{ cx: 36 }}
                      animate={{ cx: 36 + (528 * s.progress) / 100 }}
                      transition={{ duration: 0.6 }}
                    />
                  </svg>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <span className="text-xs text-slate-400 font-mono-num">Progress: {s.progress}%</span>
                  <div className="flex flex-wrap gap-2">
                    {isDelayed && (
                      <button onClick={() => handleAction(s.vehicle, 'resolve')} className="btn-warn text-xs py-1">
                        <Icon name="zap" className="w-3.5 h-3.5" />
                        Reroute &amp; Clear Delay
                      </button>
                    )}
                    {!isDone && (
                      <button onClick={() => handleAction(s.vehicle, 'advance')} className="btn-secondary text-xs py-1">
                        Advance +25%
                      </button>
                    )}
                    {isDone && (
                      <button onClick={() => handleAction(s.vehicle, 'reset-route')} className="btn-ghost text-xs py-1 border border-slate-700">
                        Dispatch New Run
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
