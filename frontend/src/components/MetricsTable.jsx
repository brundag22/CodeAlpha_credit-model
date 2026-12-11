import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { getMetrics } from "../api";
import { Award, Activity, BarChart3 } from "lucide-react";

const metricKeys = [
  { key: "roc_auc", label: "ROC-AUC", color: "#22d3ee" },
  { key: "f1_score", label: "F1-Score", color: "#34d399" },
  { key: "precision", label: "Precision", color: "#a78bfa" },
  { key: "recall", label: "Recall", color: "#f472b6" },
  { key: "accuracy", label: "Accuracy", color: "#fbbf24" },
];

export default function MetricsTable() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bestModel, setBestModel] = useState("");

  useEffect(() => {
    getMetrics()
      .then((res) => {
        setBestModel(res.best_model || "");
        const models = res.models || {};
        const rows = Object.entries(models).map(([name, m]) => ({
          name,
          roc_auc: m.roc_auc ?? 0,
          f1_score: m.f1_score ?? 0,
          precision: m.precision ?? 0,
          recall: m.recall ?? 0,
          accuracy: m.accuracy ?? 0,
        }));
        setData(rows);
      })
      .catch(() => setData([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="glass rounded-2xl p-10 flex flex-col items-center justify-center text-slate-400">
        <Activity className="w-8 h-8 animate-spin mb-2" />
        <span>Loading benchmark metrics…</span>
      </div>
    );
  }

  const rows = data || [];
  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Model Benchmark</h2>
            <p className="text-sm text-slate-400">Cross-validated held-out test performance across all four algorithms.</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold bg-sky-500/10 text-sky-300 border border-sky-500/20`}>
            Best: {bestModel}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-700/40">
                <th className="pb-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Model</th>
                {metricKeys.map((m) => (
                  <th key={m.key} className="pb-3 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right pr-4">{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-b border-slate-700/20 hover:bg-slate-800/30 transition-colors group">
                  <td className="py-4 text-sm font-medium text-slate-200 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition-colors" />
                    {row.name}
                    {row.name === bestModel && <span className="ml-2 text-[10px] bg-sky-500/10 text-sky-400 px-2 py-0.5 rounded">BEST</span>}
                  </td>
                  {metricKeys.map((m) => (
                    <td key={m.key} className="py-4 text-sm text-right text-slate-300 pr-4 font-mono">
                      {row[m.key]?.toFixed(3)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Radar-style comparison via grouped bar chart for ROC-AUC + F1 */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="glass rounded-2xl p-6">
          <h3 className="text-sm font-bold text-white mb-4">ROC-AUC Comparison</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="text-slate-700" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tickFormatter={(v) => v.toFixed(2)} domain={[0, 1]} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-slate-800 p-2 rounded border border-slate-700 text-sm">
                        <div className="font-medium">{payload[0].payload.name}</div>
                        <div className="text-slate-300">ROC-AUC: {payload[0].value.toFixed(3)}</div>
                      </div>
                    );
                  }
                  return null;
                }} />
                <Bar dataKey="roc_auc" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="glass rounded-2xl p-6">
          <h3 className="text-sm font-bold text-white mb-4">F1-Score Comparison</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="text-slate-700" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tickFormatter={(v) => v.toFixed(2)} domain={[0, 1]} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Bar dataKey="f1_score" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
