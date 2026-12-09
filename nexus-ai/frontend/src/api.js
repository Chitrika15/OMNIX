import { useCallback, useEffect, useState } from 'react';

export async function api(path, body, method = body !== undefined ? 'POST' : 'GET') {
  const res = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d) => d.msg).join(', ')
          : 'Request failed. Please check your inputs.';
    throw new Error(msg);
  }
  return data;
}

export function useApi(path, deps = []) {
  const [data, setData] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api(path);
      setData(d);
      return d;
    } catch (err) {
      setError(err.message || 'Failed to load data');
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [path, ...deps]);

  useEffect(() => {
    reload();
  }, [reload]);

  return [data, reload, { loading, error }];
}

export function formatRs(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '₹0';
  return '₹' + Number(amount).toLocaleString('en-IN');
}

export function riskMeta(score) {
  if (score > 66) return { label: 'High', tone: 'rose', bar: '#F43F5E', text: 'text-rose-400' };
  if (score > 33) return { label: 'Medium', tone: 'amber', bar: '#F59E0B', text: 'text-amber-400' };
  return { label: 'Low', tone: 'emerald', bar: '#10B981', text: 'text-emerald-400' };
}

export function statusTone(status = '') {
  const s = status.toLowerCase();
  if (s.includes('executed') || s.includes('approved') || s.includes('delivered') || s.includes('paid') || s.includes('healthy')) {
    return 'emerald';
  }
  if (s.includes('awaiting') || s.includes('pending') || s.includes('transit') || s.includes('warning') || s.includes('changes')) {
    return 'amber';
  }
  if (s.includes('reject') || s.includes('delay') || s.includes('critical') || s.includes('disrupt')) {
    return 'rose';
  }
  return 'cyan';
}
