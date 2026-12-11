import { useState, useEffect } from "react";
import { LayoutDashboard, BarChart3, FileText, Settings, Zap, ShieldCheck } from "lucide-react";
import ThemeToggle from "./components/ThemeToggle";
import AssessmentForm from "./components/AssessmentForm";
import ResultsPanel from "./components/ResultsPanel";
import MetricsTable from "./components/MetricsTable";
import BatchTab from "./components/BatchTab";
import { health, predict } from "./api";

const TABS = [
  { key: "assess", label: "Assess", icon: Zap },
  { key: "benchmark", label: "Model Benchmark", icon: BarChart3 },
  { key: "batch", label: "Batch Scoring", icon: FileText },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("assess");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [apiStatus, setApiStatus] = useState(null);

  useEffect(() => {
    health()
      .then(setApiStatus)
      .catch(() => setApiStatus({ status: "offline", active_model: "unknown" }));
  }, []);

  const handlePredict = async (applicant) => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await predict(applicant);
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen transition-colors duration-300">
      {/* Navbar */}
      <nav className="glass border-b border-slate-700/30 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-sky-400" />
            <span className="font-bold text-xl tracking-tight text-white">CreditScore AI</span>
          </div>
          <div className="hidden md:flex items-center gap-1">
            <span className="text-xs font-medium text-slate-400">
              {apiStatus?.status === "ok" ? "●" : "○"}
              <span className="ml-1">{apiStatus?.active_model || "model"} • API {apiStatus?.status || "offline"}</span>
            </span>
          </div>
          <ThemeToggle />
        </div>
        <div className="max-w-7xl mx-auto px-4 mt-3 flex gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? "bg-sky-500/10 text-sky-300 border border-sky-500/20 shadow-[0_0_0_1px_rgba(14,165,233,0.2)]"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Error banner */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm flex items-center gap-3">
            <AlertCircleIcon className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        </div>}

        {activeTab === "assess" && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <AssessmentForm onSubmit={handlePredict} />
            </div>
            <div className="lg:col-span-5 space-y-6">
              {loading && (
                <div className="glass rounded-2xl p-12 flex flex-col items-center justify-center text-slate-400">
                  <svg className="w-10 h-10 animate-spin mb-3" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Scoring applicant…</span>
                </div>
              )}
              {!loading && result && <ResultsPanel result={result} />}
              {!loading && !result && (
                <div className="glass rounded-2xl p-10 flex flex-col items-center justify-center text-center">
                  <ShieldCheck className="w-12 h-12 text-slate-600 mb-4" />
                  <h3 className="text-lg font-bold text-white mb-2">Credit Assessment</h3>
                  <p className="text-sm text-slate-400 max-w-xs">
                    Complete the form on the left to generate a live credit score, risk tier, and SHAP explainability factors.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "benchmark" && <MetricsTable />}

        {activeTab === "batch" && <BatchTab />}
      </main>

      <footer className="border-t border-slate-800/50 bg-slate-950/80 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 text-xs text-slate-500 text-center">
          CodeAlpha Task 1 — Credit Scoring Model • Logistic Regression • Decision Tree • Random Forest • XGBoost • SHAP Explainability
        </div>
      </footer>
    </div>
  );
}

function AlertCircleIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      viewBox="0 0 20 20"
      fill="currentColor"
      {...props}
    >
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
        clipRule="evenodd"
      />
    </svg>
  );
}
