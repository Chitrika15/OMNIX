import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Badge, CommandPalette, ToastProvider, useToast } from './components/UI';
import { Icon } from './components/Icons';
import { api, useApi } from './api';
import OverviewPage from './pages/OverviewPage';
import AgentsPage from './pages/AgentsPage';
import OrdersPage from './pages/OrdersPage';
import ApprovalsPage from './pages/ApprovalsPage';
import InventoryPage from './pages/InventoryPage';
import ProcurementPage from './pages/ProcurementPage';
import TransportPage from './pages/TransportPage';
import FinancePage from './pages/FinancePage';
import OperationsPage from './pages/OperationsPage';
import InsightsPage from './pages/InsightsPage';

const NAV_ITEMS = [
  { path: '/', label: 'Overview', group: 'Command', icon: 'overview' },
  { path: '/agents', label: 'AI Copilot & Agents', group: 'Command', icon: 'bot' },
  { path: '/orders', label: 'Orders & What-If', group: 'Workflow', icon: 'orders' },
  { path: '/approvals', label: 'Approvals', group: 'Workflow', icon: 'approvals' },
  { path: '/inventory', label: 'Inventory', group: 'Departments', icon: 'inventory' },
  { path: '/procurement', label: 'Procurement', group: 'Departments', icon: 'procurement' },
  { path: '/transport', label: 'Transport', group: 'Departments', icon: 'transport' },
  { path: '/finance', label: 'Finance', group: 'Departments', icon: 'finance' },
  { path: '/operations', label: 'Operations', group: 'Departments', icon: 'operations' },
  { path: '/insights', label: 'Risk & Activity', group: 'Telemetry', icon: 'insights' },
];

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [dashboard, reloadDashboard] = useApi('dashboard');
  const [logs, setLogs] = useState([]);
  const [wsLive, setWsLive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Sync initial logs from dashboard
  useEffect(() => {
    if (dashboard?.log) setLogs(dashboard.log);
  }, [dashboard?.log]);

  // Live WebSocket stream
  useEffect(() => {
    let ws;
    let timer;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => setWsLive(true);
      ws.onmessage = (ev) => {
        try {
          const incoming = JSON.parse(ev.data);
          if (Array.isArray(incoming)) setLogs(incoming);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        setWsLive(false);
        if (!closed) timer = setTimeout(connect, 2500);
      };
    };

    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, []);

  // Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleRunDemo = async () => {
    try {
      await api('demo', {});
      toast('Demo scenario initialized', 'cyan');
      await reloadDashboard();
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const handleReset = async () => {
    try {
      await api('reset', {});
      toast('Simulation reset to baseline', 'amber');
      await reloadDashboard();
      navigate('/');
    } catch (e) {
      toast(e.message, 'rose');
    }
  };

  const pendingApprovals = dashboard?.kpis?.['Waiting for approval'] || 0;
  const lowStockCount = dashboard?.low?.length || 0;
  const activeNav = NAV_ITEMS.find((n) => n.path === pathname) || NAV_ITEMS[0];

  const groups = ['Command', 'Workflow', 'Departments', 'Telemetry'];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside
        className={`${
          mobileMenu ? 'block' : 'hidden'
        } lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/90 bg-[#07101D]/95 backdrop-blur-xl`}
      >
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 flex items-center justify-center font-bold shadow-lg shadow-cyan-500/20">
              O
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-white">OMNIX</div>
              <div className="text-[11px] text-cyan-400/90">Autonomous Ops Twin</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-5 overflow-y-auto">
          {groups.map((grp) => (
            <div key={grp}>
              <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {grp}
              </div>
              <div className="space-y-1">
                {NAV_ITEMS.filter((i) => i.group === grp).map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenu(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                        isActive
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon name={item.icon} className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.path === '/approvals' && pendingApprovals > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        {pendingApprovals}
                      </span>
                    )}
                    {item.path === '/inventory' && lowStockCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        {lowStockCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${wsLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              {wsLive ? 'Live Telemetry' : 'Reconnecting'}
            </span>
            <span className="font-mono-num text-[11px] text-slate-500">v2.0 Sim</span>
          </div>
          <button onClick={handleReset} className="btn-secondary w-full text-xs">
            <Icon name="refresh" className="w-3.5 h-3.5" />
            Reset Simulation
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#050B14]/85 backdrop-blur-md px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu((m) => !m)}
              className="lg:hidden btn-secondary py-1.5 px-2.5 text-xs"
            >
              Menu
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                {activeNav.label}
              </h1>
              <p className="text-[11px] text-slate-400">
                Synthetic factory simulation · Zero real transactions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setPaletteOpen(true)}
              className="btn-secondary text-xs py-1.5 px-3 text-slate-300"
            >
              <Icon name="search" className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Quick Command</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-400">
                Ctrl+K
              </kbd>
            </button>

            {pendingApprovals > 0 && (
              <button onClick={() => navigate('/approvals')} className="btn-warn text-xs py-1.5">
                <Icon name="approvals" className="w-3.5 h-3.5" />
                {pendingApprovals} Pending
              </button>
            )}

            <button onClick={handleRunDemo} className="btn-primary text-xs py-1.5">
              <Icon name="play" className="w-3 h-3" />
              Demo
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<OverviewPage dashboard={dashboard} reloadDashboard={reloadDashboard} logs={logs} />} />
            <Route path="/agents" element={<AgentsPage />} />
            <Route path="/orders" element={<OrdersPage onMutate={reloadDashboard} />} />
            <Route path="/approvals" element={<ApprovalsPage onMutate={reloadDashboard} />} />
            <Route path="/inventory" element={<InventoryPage onMutate={reloadDashboard} />} />
            <Route path="/procurement" element={<ProcurementPage onMutate={reloadDashboard} />} />
            <Route path="/transport" element={<TransportPage onMutate={reloadDashboard} />} />
            <Route path="/finance" element={<FinancePage onMutate={reloadDashboard} />} />
            <Route path="/operations" element={<OperationsPage onMutate={reloadDashboard} />} />
            <Route path="/insights" element={<InsightsPage logs={logs} />} />
          </Routes>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        pages={NAV_ITEMS}
        onNavigate={navigate}
        onRunDemo={handleRunDemo}
        onReset={handleReset}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </ToastProvider>
  );
}
