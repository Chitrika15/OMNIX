import { useState } from 'react';
import { AgentReportCard, Badge, Card, EmptyState, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, useApi } from '../api';

const SUGGESTED_PROMPTS = [
  'Check inventory shortages',
  'Who is the cheapest and fastest vendor?',
  'Summarize budget and pending invoices',
  'Are any transport routes delayed?',
  'What is our production capacity and delay status?',
  'Give an executive risk summary',
];

export default function AgentsPage() {
  const [reports, reloadReports] = useApi('agents');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'OMNIX Multi-Agent Copilot online. Ask about inventory shortages, vendor quotes, budget/invoices, fleet delays, production shifts, or an executive risk brief.',
    },
  ]);
  const toast = useToast();

  const ask = async (question) => {
    const q = (question ?? input).trim();
    if (!q || busy) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    if (!question) setInput('');
    setBusy(true);
    try {
      const res = await api('ai/command', { text: q });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (e) {
      toast(e.message, 'rose');
      setMessages((prev) => [...prev, { role: 'assistant', text: 'Error querying agents: ' + e.message }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Copilot Chat */}
        <Card
          title="OMNIX Copilot"
          subtitle="Rule-based multi-agent router with optional Gemini fallback"
          icon="bot"
          className="lg:col-span-7 flex flex-col"
          action={<Badge tone="emerald">6 Agents Online</Badge>}
        >
          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1 mb-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-50'
                      : 'glass-subpanel text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 mb-3">
            {SUGGESTED_PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => ask(p)}
                className="text-xs px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-200 transition"
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
            className="flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask any operational question..."
              className="input-field flex-1"
            />
            <button type="submit" disabled={busy} className="btn-primary shrink-0">
              <Icon name="sparkles" className="w-4 h-4" />
              {busy ? 'Thinking...' : 'Ask'}
            </button>
          </form>
        </Card>

        {/* Agent Pipeline Overview */}
        <Card
          title="Multi-Agent Architecture"
          subtitle="How each order is evaluated autonomously"
          icon="sparkles"
          className="lg:col-span-5"
        >
          <div className="space-y-2.5">
            {[
              ['Inventory Agent', 'Computes product BOM shortfalls against live stock levels', 'inventory'],
              ['Procurement Agent', 'Scores active vendors on reliability, lead time & pricing', 'procurement'],
              ['Finance Agent', 'Validates total PO + freight cost against remaining budget', 'finance'],
              ['Transport Agent', 'Assigns fleet vehicle & estimates material arrival ETA', 'transport'],
              ['Operations Agent', 'Calculates plant schedule vs customer SLA deadline', 'operations'],
              ['Orchestrator', 'Synthesizes all 5 reports into a unified feasibility plan', 'sparkles'],
            ].map(([name, desc, icon], i) => (
              <div key={name} className="glass-subpanel p-3 flex items-start gap-3">
                <div className="h-7 w-7 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0 text-xs font-mono-num">
                  {i + 1}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Icon name={icon} className="w-3.5 h-3.5 text-cyan-400" />
                    {name}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Latest Saved Analysis Reports */}
      <Card
        title="Latest Order Diagnostic Reports"
        subtitle="Detailed findings from the most recent analyzed order"
        icon="insights"
        action={
          <button onClick={reloadReports} className="btn-secondary text-xs">
            <Icon name="refresh" className="w-3.5 h-3.5" />
            Refresh
          </button>
        }
      >
        {!reports || reports.length === 0 ? (
          <EmptyState
            icon="bot"
            title="No agent reports generated yet"
            description="Create and analyze an order on the Orders page (or run the Demo) to see all 6 agents collaborate."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {reports.map((r, idx) => (
              <AgentReportCard key={r.agent} report={r} index={idx} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
