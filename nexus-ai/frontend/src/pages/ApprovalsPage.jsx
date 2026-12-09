import { useMemo, useState } from 'react';
import { Badge, Card, EmptyState, useToast } from '../components/UI';
import { Icon } from '../components/Icons';
import { api, formatRs, riskMeta, statusTone, useApi } from '../api';

export default function ApprovalsPage({ onMutate }) {
  const [approvals = [], reloadApprovals] = useApi('approvals');
  const [filter, setFilter] = useState('all');
  const [notes, setNotes] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const toast = useToast();

  const grouped = useMemo(() => {
    const map = new Map();
    approvals.forEach((a) => {
      if (filter === 'pending' && !a.open) return;
      if (filter === 'approved' && a.state !== 'Approved') return;
      if (filter === 'rejected' && !['Rejected', 'Changes requested'].includes(a.state)) return;

      if (!map.has(a.order)) {
        map.set(a.order, {
          orderId: a.order,
          customer: a.customer,
          product: a.product,
          quantity: a.quantity,
          orderStatus: a.order_status,
          items: [],
        });
      }
      map.get(a.order).items.push(a);
    });
    return Array.from(map.values()).reverse();
  }, [approvals, filter]);

  const decide = async (itemId, decision) => {
    setBusyKey(itemId);
    try {
      const updated = await api(`approvals/${itemId}/${decision}`, { note: notes[itemId] || '' });
      toast(
        updated.status === 'Executed (simulated)'
          ? `Order #${updated.id} fully approved & executed!`
          : `Decision recorded: ${decision.replace('-', ' ')}`,
        updated.status === 'Executed (simulated)' ? 'emerald' : 'cyan'
      );
      await reloadApprovals();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    } finally {
      setBusyKey(null);
    }
  };

  const approveAll = async (orderId) => {
    setBusyKey(`all-${orderId}`);
    try {
      const updated = await api(`approvals/order/${orderId}/approve-all`, { note: 'Batch approved by manager' });
      toast(
        updated.status === 'Executed (simulated)'
          ? `Order #${orderId} approved & executed (${updated.po || 'PO generated'})`
          : `All pending items approved for Order #${orderId}`,
        updated.status === 'Executed (simulated)' ? 'emerald' : 'amber'
      );
      await reloadApprovals();
      onMutate?.();
    } catch (e) {
      toast(e.message, 'rose');
    } finally {
      setBusyKey(null);
    }
  };

  const pendingCount = approvals.filter((a) => a.open).length;

  return (
    <div className="space-y-5">
      <Card
        title="Manager Approval Center"
        subtitle="An order executes automatically once all 5 departmental checkpoints are approved"
        icon="approvals"
        action={
          <div className="flex flex-wrap gap-1.5">
            {[
              ['all', `All (${approvals.length})`],
              ['pending', `Pending (${pendingCount})`],
              ['approved', 'Approved'],
              ['rejected', 'Flagged / Rejected'],
            ].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                  filter === k
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        {grouped.length === 0 ? (
          <EmptyState
            icon="approvals"
            title="No approvals matching this filter"
            description="Create and analyze an order (or run the Demo scenario) to review generated approval gates."
          />
        ) : (
          <div className="space-y-5">
            {grouped.map((g) => {
              const approvedInGroup = g.items.filter((i) => i.state === 'Approved').length;
              const hasOpen = g.items.some((i) => i.open);
              return (
                <div key={g.orderId} className="glass-subpanel p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-semibold text-white">
                          Order #{g.orderId} · {g.customer}
                        </h3>
                        <Badge tone={statusTone(g.orderStatus)}>{g.orderStatus}</Badge>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {g.quantity}x {g.product} · {approvedInGroup}/{g.items.length} checkpoints approved
                      </p>
                    </div>
                    {hasOpen && (
                      <button
                        disabled={busyKey === `all-${g.orderId}`}
                        onClick={() => approveAll(g.orderId)}
                        className="btn-success text-xs"
                      >
                        <Icon name="check" className="w-4 h-4" />
                        Approve All Remaining
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {g.items.map((item) => {
                      const rm = riskMeta(item.risk);
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-800 bg-[#050C17] p-3.5 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                                  {item.agent} Agent
                                </span>
                                <h4 className="text-sm font-semibold text-white">{item.kind}</h4>
                              </div>
                              <Badge tone={statusTone(item.state)}>{item.state}</Badge>
                            </div>
                            <p className="text-xs text-slate-200 mt-2">{item.action}</p>
                            <p className="text-xs text-slate-400 mt-1">Reason: {item.reason}</p>
                            <div className="flex items-center gap-3 mt-2.5 text-xs">
                              <span className="font-mono-num text-emerald-300">
                                Cost: {formatRs(item.cost)}
                              </span>
                              <span className={`font-mono-num ${rm.text}`}>
                                Risk: {item.risk}/100 ({rm.label})
                              </span>
                            </div>
                            {item.note && (
                              <p className="text-[11px] text-cyan-200/80 mt-2 italic">
                                Note: "{item.note}"
                              </p>
                            )}
                          </div>

                          {item.open && (
                            <div className="space-y-2 pt-2 border-t border-slate-800/80">
                              <input
                                value={notes[item.id] || ''}
                                onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })}
                                placeholder="Optional manager note..."
                                className="input-field py-1.5 text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  disabled={busyKey === item.id}
                                  onClick={() => decide(item.id, 'approve')}
                                  className="btn-success text-xs py-1.5 flex-1"
                                >
                                  Approve
                                </button>
                                <button
                                  disabled={busyKey === item.id}
                                  onClick={() => decide(item.id, 'request-changes')}
                                  className="btn-warn text-xs py-1.5"
                                >
                                  Changes
                                </button>
                                <button
                                  disabled={busyKey === item.id}
                                  onClick={() => decide(item.id, 'reject')}
                                  className="btn-danger text-xs py-1.5"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
