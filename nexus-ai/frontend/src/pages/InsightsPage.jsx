import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Badge, Card, EmptyState } from '../components/UI';
import { Icon } from '../components/Icons';
import { riskMeta, useApi } from '../api';

export default function InsightsPage({ logs }) {
  const [risks = []] = useApi('risks');
  const [search, setSearch] = useState('');

  const filteredLogs = (logs || [])
    .slice()
    .reverse()
    .filter((line) => line.toLowerCase().includes(search.toLowerCase()));

  const downloadCsv = () => {
    const csv = ['Timestamp,Message', ...(logs || []).map((l) => `"${l.slice(0, 8)}","${l.slice(10).replace(/"/g, '""')}"`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'omnix-activity-log.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <Card
        title="Operational Risk Matrix"
        subtitle="Scores derived from the latest saved multi-agent order analysis"
        icon="insights"
        action={
          <a href="/api/report.pdf" className="btn-primary text-xs">
            <Icon name="download" className="w-3.5 h-3.5" />
            Download Executive PDF
          </a>
        }
      >
        {risks.length === 0 ? (
          <EmptyState
            icon="insights"
            title="No risk telemetry yet"
            description="Analyze an order or run the Demo scenario to populate department risk scores."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={risks} layout="vertical" margin={{ left: 20 }}>
                  <XAxis type="number" domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                  <YAxis type="category" dataKey="name" width={140} stroke="#CBD5E1" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#07101D', borderColor: '#1E293B', borderRadius: 12 }} />
                  <Bar dataKey="score" radius={[0, 6, 6, 0]}>
                    {risks.map((entry) => (
                      <Cell key={entry.name} fill={riskMeta(entry.score).bar} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="lg:col-span-5 space-y-2.5">
              {risks.map((r) => {
                const rm = riskMeta(r.score);
                return (
                  <div key={r.name} className="glass-subpanel p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">{r.name}</span>
                      <Badge tone={rm.tone}>
                        {r.score}/100 · {r.level}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{r.why}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <Card
        title="Audit & Telemetry Activity Log"
        subtitle={`${filteredLogs.length} event(s) recorded via live WebSocket`}
        icon="bot"
        action={
          <div className="flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter logs..."
              className="input-field py-1.5 text-xs w-44"
            />
            <button onClick={downloadCsv} className="btn-secondary text-xs py-1.5">
              <Icon name="download" className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        }
      >
        <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
          {filteredLogs.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No log events match your filter.</p>
          ) : (
            filteredLogs.map((l, idx) => (
              <div key={idx} className="glass-subpanel px-3.5 py-2 text-xs font-mono-num text-slate-300">
                {l}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
