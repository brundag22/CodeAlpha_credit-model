import numpy as np
import pandas as pd

NUMERIC_FEATURES = [
    "age",
    "annual_income",
    "employment_years",
    "total_debt",
    "credit_utilization",
    "credit_history_years",
    "open_credit_lines",
    "late_payments_30d",
    "late_payments_60d",
    "late_payments_90d",
    "loan_amount",
    # Engineered features
    "debt_to_income_ratio",
    "loan_to_income_ratio",
    "delinquency_severity_index",
    "credit_age_ratio",
]

CATEGORICAL_FEATURES = [
    "loan_purpose",
    "home_ownership",
]


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Adds domain-specific financial ratios from raw applicant data."""
    data = df.copy()
    safe_income = np.maximum(data["annual_income"].astype(float), 1.0)
    safe_age = np.maximum(data["age"].astype(float) - 18.0, 1.0)

    data["debt_to_income_ratio"] = (data["total_debt"].astype(float) / safe_income).round(4)
    data["loan_to_income_ratio"] = (data["loan_amount"].astype(float) / safe_income).round(4)
    data["delinquency_severity_index"] = (
        data["late_payments_30d"].astype(float) * 1.0
        + data["late_payments_60d"].astype(float) * 2.5
        + data["late_payments_90d"].astype(float) * 4.5
    ).round(2)
    data["credit_age_ratio"] = np.clip(
        data["credit_history_years"].astype(float) / safe_age, 0.0, 1.0
    ).round(4)

    return data