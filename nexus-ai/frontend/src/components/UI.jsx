import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './Icons';
import { formatRs, riskMeta } from '../api';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const push = useCallback((message, tone = 'cyan') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => {
            const cls =
              t.tone === 'rose'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                : t.tone === 'emerald'
                  ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
                  : t.tone === 'amber'
                    ? 'border-amber-500/40 bg-amber-950/90 text-amber-100'
                    : 'border-cyan-500/40 bg-slate-900/95 text-cyan-50';
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-md ${cls}`}
              >
                <span>{t.message}</span>
                <button
                  onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
                  className="opacity-70 hover:opacity-100"
                >
                  <Icon name="x" className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const TONE_MAP = {
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  slate: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
};

export function Badge({ children, tone = 'cyan', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_MAP[tone] || TONE_MAP.cyan} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ title, subtitle, icon, action, children, className = '' }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className={`glass-panel p-5 ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-2.5">
            {icon && (
              <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shrink-0">
                <Icon name={icon} className="w-4 h-4" />
              </div>
            )}
            <div>
              {title && <h2 className="text-base font-semibold text-white tracking-tight">{title}</h2>}
              {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </motion.section>
  );
}

export function KpiCard({ label, value, hint, icon, tone = 'cyan', progress, onClick }) {
  const accent =
    tone === 'emerald'
      ? 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/25 text-emerald-300'
      : tone === 'amber'
        ? 'from-amber-500/20 to-amber-500/5 border-amber-500/25 text-amber-300'
        : tone === 'rose'
          ? 'from-rose-500/20 to-rose-500/5 border-rose-500/25 text-rose-300'
          : 'from-cyan-500/20 to-cyan-500/5 border-cyan-500/25 text-cyan-300';

  const barBg =
    tone === 'emerald'
      ? 'bg-emerald-400'
      : tone === 'amber'
        ? 'bg-amber-400'
        : tone === 'rose'
          ? 'bg-rose-400'
          : 'bg-cyan-400';

  return (
    <motion.div
      whileHover={onClick ? { y: -2 } : undefined}
      onClick={onClick}
      className={`glass-panel p-4 relative overflow-hidden ${onClick ? 'cursor-pointer hover:border-cyan-500/40 transition' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="text-2xl font-bold text-white mt-1.5 font-mono-num">{value}</p>
        </div>
        <div className={`h-9 w-9 rounded-xl bg-gradient-to-br border flex items-center justify-center ${accent}`}>
          <Icon name={icon} className="w-4 h-4" />
        </div>
      </div>
      {hint && <p className="text-xs text-slate-400 mt-2">{hint}</p>}
      {typeof progress === 'number' && (
        <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barBg}`}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </motion.div>
  );
}

export function EmptyState({ icon = 'sparkles', title, description, action }) {
  return (
    <div className="glass-subpanel p-8 text-center flex flex-col items-center justify-center gap-3">
      <div className="h-12 w-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-cyan-400">
        <Icon name={icon} className="w-6 h-6" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {description && <p className="text-xs text-slate-400 mt-1 max-w-md">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function AgentReportCard({ report, index = 0 }) {
  const rm = riskMeta(report.risk);
  const agentIcons = {
    Inventory: 'inventory',
    Procurement: 'procurement',
    Finance: 'finance',
    Transport: 'transport',
    Operations: 'operations',
    Orchestrator: 'sparkles',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="glass-panel p-4 border-l-4"
      style={{ borderLeftColor: rm.bar }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-800/90 border border-slate-700 flex items-center justify-center text-cyan-300">
            <Icon name={agentIcons[report.agent] || 'bot'} className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                {report.agent} Agent
              </span>
              <Badge tone={rm.tone}>
                Risk {report.risk}/100 · {rm.label}
              </Badge>
            </div>
            <h3 className="text-sm font-semibold text-white mt-0.5">{report.found}</h3>
          </div>
        </div>
        {typeof report.cost === 'number' && report.cost > 0 && (
          <span className="text-sm font-semibold font-mono-num text-emerald-300">
            {formatRs(report.cost)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
        <div className="glass-subpanel p-2.5">
          <span className="text-slate-400 block mb-0.5">Rationale</span>
          <span className="text-slate-200">{report.why}</span>
        </div>
        <div className="glass-subpanel p-2.5">
          <span className="text-slate-400 block mb-0.5">Recommended Action</span>
          <span className="text-cyan-200 font-medium">{report.action}</span>
        </div>
        <div className="glass-subpanel p-2.5">
          <span className="text-slate-400 block mb-0.5">Data Source</span>
          <span className="text-slate-300">{report.data}</span>
        </div>
        <div className="glass-subpanel p-2.5">
          <span className="text-slate-400 block mb-0.5">Impact if Ignored</span>
          <span className="text-rose-300">{report.if_ignored}</span>
        </div>
      </div>

      {report.quotes && report.quotes.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-1.5 pr-3">Vendor Quote</th>
                <th className="py-1.5 px-3">Total Cost</th>
                <th className="py-1.5 px-3">Lead Time</th>
                <th className="py-1.5 px-3">Reliability</th>
                <th className="py-1.5 pl-3">Score</th>
              </tr>
            </thead>
            <tbody>
              {report.quotes.map((q) => (
                <tr
                  key={q.name}
                  className={`border-b border-slate-800/60 ${q.name === report.vendor ? 'text-cyan-300 bg-cyan-500/5 font-medium' : 'text-slate-300'}`}
                >
                  <td className="py-1.5 pr-3">
                    {q.name} {q.name === report.vendor && <Badge tone="cyan" className="ml-1">Selected</Badge>}
                  </td>
                  <td className="py-1.5 px-3 font-mono-num">{formatRs(q.total)}</td>
                  <td className="py-1.5 px-3 font-mono-num">{q.days}d</td>
                  <td className="py-1.5 px-3 font-mono-num">{q.reliability}%</td>
                  <td className="py-1.5 pl-3 font-mono-num">{q.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
}

export function CommandPalette({ open, onClose, pages, onNavigate, onRunDemo, onReset }) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const actions = [
    ...pages.map((p) => ({
      id: p.path,
      label: `Go to ${p.label}`,
      sub: p.group,
      icon: p.icon,
      run: () => {
        onNavigate(p.path);
        onClose();
      },
    })),
    {
      id: 'demo',
      label: 'Run Demo Scenario',
      sub: 'Quick Action',
      icon: 'play',
      run: () => {
        onRunDemo();
        onClose();
      },
    },
    {
      id: 'pdf',
      label: 'Download Executive PDF Report',
      sub: 'Export',
      icon: 'download',
      run: () => {
        window.open('/api/report.pdf', '_blank');
        onClose();
      },
    },
    {
      id: 'reset',
      label: 'Reset Simulation Data',
      sub: 'Danger Zone',
      icon: 'refresh',
      run: () => {
        onReset();
        onClose();
      },
    },
  ].filter((a) => a.label.toLowerCase().includes(query.toLowerCase()) || a.sub.toLowerCase().includes(query.toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-lg overflow-hidden border-cyan-500/30"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800">
          <Icon name="search" className="w-4 h-4 text-cyan-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module or trigger command..."
            className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <kbd className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {actions.length === 0 ? (
            <p className="text-xs text-slate-400 p-4 text-center">No matching commands.</p>
          ) : (
            actions.map((a) => (
              <button
                key={a.id}
                onClick={a.run}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm text-slate-200 hover:bg-cyan-500/10 hover:text-cyan-200 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Icon name={a.icon} className="w-4 h-4 text-cyan-400" />
                  {a.label}
                </span>
                <span className="text-[11px] text-slate-500">{a.sub}</span>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
