import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

export default function ShapChart({ factors }) {
  if (!factors || factors.length === 0) {
    return (
      <div className="glass p-6 rounded-2xl flex flex-col items-center justify-center h-64">
        <span className="text-slate-500 text-sm">No explainability data available</span>
      </div>
    );
  }

  // Sort ascending for display (most impactful at top)
  const data = [...factors].sort((a, b) => Math.abs(a.shap_value) - Math.abs(b.shap_value));

  const customTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const sign = item.shap_value >= 0 ? "+" : "";
      return (
        <div className="bg-slate-800 p-2 rounded border border-slate-700 text-sm">
          <div className="font-medium">{item.feature}</div>
          <div className={`text-xs ${item.shap_value >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {sign}{item.shap_value.toFixed(3)}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="glass rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
        <span className="w-5 h-5 rounded bg-slate-700 flex items-center justify-center text-[10px] text-slate-400">
          ↕
        </span>
        SHAP Explainability — Top Drivers
      </h3>
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={data} margin={{ left: 110, right: 30, top: 20, bottom: 20 }}>
            <XAxis
              type="number"
              label={{ value: "SHAP value (impact on score)", position: "bottom", offset: 0 }}
              tickFormatter={(v) => v.toFixed(2)}
              domain={["dataMin", "dataMax"]}
              tickLine={false}
              axisLine={false}
            />
            <YAxis dataKey="feature" tickLine={false} axisLine={false} width={110} />
            <Tooltip content={<customTooltip />} />
            <Bar dataKey="shap_value" radius={[0, 4, 4, 0]} background={{ radius: [0, 4, 4, 0] }}>
              {data.map((entry, i) => (
                <Cell key={`cell-${i}`} fill={entry.shap_value >= 0 ? "#10b981" : "#ef4444"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex gap-2">
        <span className="flex items-center gap-1 text-[10px] text-slate-400">
          <span className="w-3 h-3 rounded bg-emerald-500" /> Boosts score
        </span>
        <span className="flex items-center gap-1 text-[10px] text-slate-400">
          <span className="w-3 h-3 rounded bg-rose-500" /> Lowers score
        </span>
      </div>
    </div>
  );
}
