import { useState } from "react";
import { FileText, Download, AlertCircle } from "lucide-react";
import { predictBatch } from "../api";

export default function BatchTab() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleFile = (e) => {
    setFile(e.target.files?.[0] || null);
    setError(null);
    setResult(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const res = await predictBatch(file);
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const headers = Object.keys(result.rows[0] || {});
    const csv = [
      headers.join(","),
      ...result.rows.map((row) => headers.map((h) => JSON.stringify(row[h] ?? "")).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "credit_scoring_results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold text-white">Batch Scoring</h2>
            <p className="text-sm text-slate-400">Upload a CSV of applicants to score them in bulk. Required columns: annual_income, total_debt, payment_history_score, late_payments_30d, late_payments_60d, late_payments_90d, credit_utilization, credit_history_years, open_credit_lines, employment_years, loan_amount, loan_purpose, home_ownership, age.</p>
          </div>
          <label className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-sky-500/50 bg-sky-500/5 text-sky-300 hover:bg-sky-500/10 hover:border-sky-400 transition-colors cursor-pointer">
            <FileText className="w-5 h-5" />
            <span className="text-sm font-medium">Choose CSV file</span>
            <input type="file" accept=".csv" className="hidden" onChange={handleFile} />
          </label>
          {file && (
            <span className="text-xs font-medium text-slate-400 bg-slate-800 px-2 py-1 rounded">{file.name}</span>
          )}
        </div>
        <button
          onClick={handleSubmit}
          disabled={!file || loading}
          className="w-full md:w-auto bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-all"
        >
          {loading ? (
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
          ) : (
            <Download className="w-5 h-5" />
          )}
          Score Applicants
        </button>
        {error && (
          <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="glass rounded-2xl p-6 md:p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-white">Batch Results</h2>
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors"
            >
              <Download className="w-4 h-4" /> Download scored CSV
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <StatCard label="Total Rows" value={result.summary.total_rows} color="text-slate-300" />
            <StatCard label="Approved" value={result.summary.approved_count} color="text-emerald-400" />
            <StatCard label="Declined" value={result.summary.declined_count} color="text-rose-400" />
            <StatCard label="Approval Rate" value={`${result.summary.approval_rate}%`} color="text-sky-400" />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <StatCard label="Avg Credit Score" value={result.summary.average_credit_score} color="text-slate-300" />
            <StatCard label="Avg Approval Prob." value={`${result.summary.average_approval_probability}%`} color="text-sky-400" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="text-slate-400 uppercase text-xs tracking-wider">
                <tr>
                  <th className="pb-3 pr-4">Applicant</th>
                  <th className="pb-3 pr-4 text-right">Credit Score</th>
                  <th className="pb-3 pr-4 text-right">Probability</th>
                  <th className="pb-3">Tier</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.slice(0, 50).map((row, i) => (
                  <tr key={i} className="border-b border-slate-700/20 hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 pr-4 text-slate-300">#{i + 1}</td>
                    <td className="py-3 pr-4 text-right font-mono text-slate-200">{row.credit_score}</td>
                    <td className="py-3 pr-4 text-right font-mono text-slate-200">{row.approval_probability}%</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        row.risk_tier === "Low Risk" ? "text-emerald-400 bg-emerald-500/10" :
                        row.risk_tier === "Moderate Risk" ? "text-amber-400 bg-amber-500/10" :
                        "text-rose-400 bg-rose-500/10"
                      }`}>{row.risk_tier}</span>
                    </td>
                  </tr>
                ))}
                {result.rows.length > 50 && (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-xs text-slate-500">
                      Showing first 50 of {result.rows.length} rows. Download CSV for full results.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-slate-800/40 rounded-xl p-4 border border-slate-700/30">
      <div className="text-xs text-slate-500 uppercase tracking-wider">{label}</div>
      <div className={`text-lg font-bold mt-1 ${color}`}>{value}</div>
    </div>
  );
}
