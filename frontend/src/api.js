const API_BASE = import.meta.env.VITE_API_BASE || "";

export async function health() {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function getMetrics() {
  const res = await fetch(`${API_BASE}/api/metrics`);
  if (!res.ok) throw new Error(`Metrics fetch failed: ${res.status}`);
  return res.json();
}

export async function predict(applicant) {
  const res = await fetch(`${API_BASE}/api/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(applicant),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Prediction failed: ${res.status}`);
  }
  return res.json();
}

export async function predictBatch(file) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/api/predict/batch`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Batch scoring failed: ${res.status}`);
  }
  return res.json();
}

export const DEMO_PRESETS = {
  "Prime Borrower": {
    annual_income: 120000,
    total_debt: 18000,
    payment_history_score: 810,
    late_payments_30d: 0,
    late_payments_60d: 0,
    late_payments_90d: 0,
    credit_utilization: 12,
    credit_history_years: 12,
    open_credit_lines: 7,
    employment_years: 6,
    loan_amount: 25000,
    loan_purpose: "Debt Consolidation",
    home_ownership: "Mortgage",
    age: 41,
  },
  Borderline: {
    annual_income: 58000,
    total_debt: 32000,
    payment_history_score: 660,
    late_payments_30d: 2,
    late_payments_60d: 1,
    late_payments_90d: 0,
    credit_utilization: 78,
    credit_history_years: 4,
    open_credit_lines: 5,
    employment_years: 2,
    loan_amount: 15000,
    loan_purpose: "Auto",
    home_ownership: "Rent",
    age: 32,
  },
  "High Risk": {
    annual_income: 34000,
    total_debt: 41000,
    payment_history_score: 540,
    late_payments_30d: 4,
    late_payments_60d: 2,
    late_payments_90d: 1,
    credit_utilization: 96,
    credit_history_years: 2,
    open_credit_lines: 3,
    employment_years: 0.5,
    loan_amount: 12000,
    loan_purpose: "Medical",
    home_ownership: "Rent",
    age: 26,
  },
};
