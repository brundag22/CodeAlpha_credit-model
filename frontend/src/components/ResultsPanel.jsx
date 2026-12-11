import { ShieldCheck, AlertTriangle, TrendingUp, TrendingDown, ClipboardCheck } from "lucide-react";
import CreditGauge from "./CreditGauge";
import ShapChart from "./ShapChart";

export default function ResultsPanel({ result }) {
  if (!result) return null;

  const { credit_score, creditworthy, risk_tier, approval_probability, shap_factors } = result;
  const tierColor = risk_tier === "Low Risk" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : risk_tier === "Moderate Risk" ? "text-amber-400 bg-amber-500/10 border-amber-500/20" : "text-rose-400 bg-rose-500/10 border-rose-500/20";
  const tierIcon = creditworthy ? <ShieldCheck className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />;

  // Build actionable tips from negative shap factors
  const negativeFactors = (shap_factors || []).filter((f) => f.direction === "negative").slice(0, 3);
  const tipMap = {
    "payment_history_score": "Improve your payment history — pay bills on time and bring any past-due accounts current.",
    "credit_utilization": "Lower your credit utilization — aim to keep balances below 30% of your credit limits.",
    "delinquency_severity_index": "Resolve recent delinquencies — late payments (especially 60/90 days) weigh heavily on risk.",
    "debt_to_income_ratio": "Reduce your debt-to-income ratio — pay down existing balances or increase verifiable income.",
    "loan_to_income_ratio": "Consider requesting a smaller loan amount relative to your annual income.",
    "credit_history_years": "Build a longer credit history — keep older accounts open and in good standing.",
    "employment_years": "Longer, stable employment improves perceived repayment capacity.",
    "total_debt": "Pay down outstanding debt to lower overall leverage.",
    "age": "Younger credit profiles carry less history; time and responsible use help.",
    "credit_age_ratio": "Maintain older credit lines relative to your age to strengthen credit age ratio.",
  };

  const tips = negativeFactors.map((f) => tipMap[f.feature] || `${f.feature} is negatively impacting your score.`);

  return (
    <div className="space-y-6">
      {/* Gauge + summary */}
      <div className="glass rounded-2xl p-6 md:p-8">
        <div className="grid md:grid-cols-3 gap-6 items-start">
          <div className="md:col-span-1">
            <CreditGauge score={credit_score} size={300} />
          </div>
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              {tierIcon}
              <h2 className="text-2xl font-bold text-white">{creditworthy ? "Creditworthy" : "High Risk"}</h2>
              <span className={`ml-auto px-3 py-1 rounded-full text-xs font-bold ${tierColor}`}>{risk_tier}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-700/40">
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider">Approval Probability</div>
                <div className="text-2xl font-bold text-white">{approval_probability}%</div>
              </div>
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wider">Credit Score</div>
                <div className="text-2xl font-bold text-white">{credit_score}</div>
              </div>
            </div>
            <div className="bg-slate-900/40 rounded-xl p-4 border border-slate-700/30">
              <p className="text-sm text-slate-300">
                {creditworthy
                  ? "Based on the applicant's financial profile, the model predicts a strong likelihood of repayment."
                  : "The applicant's financial profile indicates elevated default risk. Review the SHAP factors below."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* SHAP chart + tips */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="lg:col-span-1">
          <ShapChart factors={shap_factors} />
        </div>
        <div className="lg:col-span-1">
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <ClipboardCheck className="w-5 h-5 text-sky-400" />
              <h3 className="text-sm font-bold text-white">Actionable Tips</h3>
            </div>
            <ul className="space-y-3 text-sm text-slate-300">
              {tips.length > 0 ? (
                tips.map((tip, i) => (
                  <li key={i} className="flex gap-3 items-start">
                    <TrendingDown className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))
              ) : (
                <li className="text-slate-400 italic">No major negative risk factors detected.</li>
              )}
            </ul>
            {creditworthy && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
                Keep up the strong financial profile — maintain low utilization and on-time payments.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
