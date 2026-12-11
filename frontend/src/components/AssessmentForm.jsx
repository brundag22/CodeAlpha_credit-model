import { useState } from "react";
import { User, CreditCard, Building2, Briefcase, Home, DollarSign, AlertCircle } from "lucide-react";
import { DEMO_PRESETS } from "../api";

const fields = [
  { key: "annual_income", label: "Annual Income ($)", type: "number", icon: DollarSign, step: "1000", min: 0 },
  { key: "total_debt", label: "Total Debt ($)", type: "number", icon: CreditCard, step: "1000", min: 0 },
  { key: "payment_history_score", label: "Payment History Score (300–850)", type: "number", icon: User, step: "1", min: 300, max: 850 },
  { key: "late_payments_30d", label: "Late Payments (30 days)", type: "number", icon: AlertCircle, step: "1", min: 0 },
  { key: "late_payments_60d", label: "Late Payments (60 days)", type: "number", icon: AlertCircle, step: "1", min: 0 },
  { key: "late_payments_90d", label: "Late Payments (90 days)", type: "number", icon: AlertCircle, step: "1", min: 0 },
  { key: "credit_utilization", label: "Credit Utilization (%)", type: "number", icon: CreditCard, step: "1", min: 0, max: 100 },
  { key: "credit_history_years", label: "Credit History (years)", type: "number", icon: Building2, step: "1", min: 0 },
  { key: "open_credit_lines", label: "Open Credit Lines", type: "number", icon: CreditCard, step: "1", min: 0 },
  { key: "employment_years", label: "Employment Length (years)", type: "number", icon: Briefcase, step: "0.5", min: 0 },
  { key: "loan_amount", label: "Loan Amount ($)", type: "number", icon: DollarSign, step: "1000", min: 0 },
  { key: "loan_purpose", label: "Loan Purpose", type: "select", options: ["Debt Consolidation", "Home Improvement", "Business", "Auto", "Education", "Medical", "Vacation", "Other"] },
  { key: "home_ownership", label: "Home Ownership", type: "select", options: ["Rent", "Mortgage", "Own"] },
  { key: "age", label: "Age", type: "number", icon: User, step: "1", min: 18, max: 100 },
];

export default function AssessmentForm({ onSubmit, preset }) {
  const [values, setValues] = useState({
    annual_income: 60000,
    total_debt: 15000,
    payment_history_score: 720,
    late_payments_30d: 0,
    late_payments_60d: 0,
    late_payments_90d: 0,
    credit_utilization: 35,
    credit_history_years: 8,
    open_credit_lines: 5,
    employment_years: 5,
    loan_amount: 20000,
    loan_purpose: "Debt Consolidation",
    home_ownership: "Rent",
    age: 35,
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleApplyPreset = (name) => {
    const p = DEMO_PRESETS[name];
    if (p) setValues(p);
  };

  const handleChange = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => { const next = { ...prev }; delete next[key]; return next; });
  };

  const validate = () => {
    const next = {};
    if (!values.annual_income || values.annual_income <= 0) next.annual_income = "Required";
    if (values.total_debt == null || values.total_debt < 0) next.total_debt = "Required";
    if (!values.payment_history_score || values.payment_history_score < 300 || values.payment_history_score > 850) next.payment_history_score = "300–850";
    if (values.credit_utilization == null || values.credit_utilization < 0 || values.credit_utilization > 100) next.credit_utilization = "0–100";
    if (!values.loan_amount || values.loan_amount <= 0) next.loan_amount = "Required";
    if (!values.age || values.age < 18 || values.age > 100) next.age = "18–100";
    if (!values.loan_purpose) next.loan_purpose = "Required";
    if (!values.home_ownership) next.home_ownership = "Required";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    onSubmit(values).finally(() => setSubmitting(false));
  };

  return (
    <div className="glass rounded-2xl p-6 md:p-8">
      <div className="flex flex-col md:flex-row md:items-start gap-6 mb-6">
        <div className="flex-1">
          <h2 className="text-lg font-bold text-white mb-1">Applicant Assessment</h2>
          <p className="text-sm text-slate-400">Enter the applicant's financial details to get a live credit score.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(DEMO_PRESETS).map(([name]) => (
            <button
              key={name}
              onClick={() => handleApplyPreset(name)}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {fields.map((field) => (
          <div key={field.key} className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              {field.label}
            </label>
            {field.type === "select" ? (
              <select
                value={values[field.key] || ""}
                onChange={(e) => handleChange(field.key, e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900/60 text-sm text-slate-200 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none transition-colors px-3 py-2"
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <input
                type={field.type}
                value={values[field.key] ?? ""}
                onChange={(e) => handleChange(field.key, e.target.value)}
                step={field.step}
                min={field.min}
                max={field.max}
                className="rounded-lg border border-slate-700 bg-slate-900/60 text-sm text-slate-200 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none transition-colors px-3 py-2"
              />
            )}
            {errors[field.key] && (
              <span className="text-[10px] text-rose-400">{errors[field.key]}</span>
            )}
          </div>
        ))}
        <button
          type="submit"
          disabled={submitting}
          className="md:col-span-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl shadow-lg shadow-sky-900/20 transition-all flex items-center justify-center gap-2"
        >
          {submitting ? (
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
          ) : (
            <CreditCard className="w-5 h-5" />
          )}
          {submitting ? "Scoring…" : "Get Credit Score"}
        </button>
      </form>
    </div>
  );
}
