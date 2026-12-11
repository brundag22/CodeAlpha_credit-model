"""Data pipeline for the Credit Scoring Model.

Loads a structured credit dataset CSV when one is provided; otherwise
automatically generates a realistic, statistically sound synthetic financial
dataset (10,000 rows) covering the full set of applicant features required by
Task 1, with a binary target ``creditworthy`` (1 = Good, 0 = Default / High Risk).
"""

from __future__ import annotations

import os
from typing import Optional

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

DEFAULT_CSV_PATH = os.path.join(os.path.dirname(__file__), "credit_data.csv")

FEATURE_COLUMNS = [
    "annual_income",
    "total_debt",
    "payment_history_score",
    "late_payments_30d",
    "late_payments_60d",
    "late_payments_90d",
    "credit_utilization",
    "credit_history_years",
    "open_credit_lines",
    "employment_years",
    "loan_amount",
    "loan_purpose",
    "home_ownership",
    "age",
]

NUMERIC_FEATURES = [
    "annual_income",
    "total_debt",
    "payment_history_score",
    "late_payments_30d",
    "late_payments_60d",
    "late_payments_90d",
    "credit_utilization",
    "credit_history_years",
    "open_credit_lines",
    "employment_years",
    "loan_amount",
    "age",
]

CATEGORICAL_FEATURES = ["loan_purpose", "home_ownership"]

TARGET_COLUMN = "creditworthy"

LOAN_PURPOSES = [
    "Debt Consolidation",
    "Home Improvement",
    "Business",
    "Auto",
    "Education",
    "Medical",
    "Vacation",
    "Other",
]

HOME_OWNERSHIP = ["Rent", "Mortgage", "Own"]

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def load_data(csv_path: Optional[str] = None) -> pd.DataFrame:
    """Load the credit dataset.

    Parameters
    ----------
    csv_path:
        Path to a CSV file. When ``None`` or the file does not exist, a
        synthetic dataset is generated automatically.

    Returns
    -------
    pd.DataFrame
        Cleaned feature frame including the ``creditworthy`` target column.
    """
    path = csv_path or DEFAULT_CSV_PATH
    if path and os.path.exists(path):
        df = pd.read_csv(path)
        return _validate_and_clean(df)
    return generate_synthetic_data()


def generate_synthetic_data(
    n_samples: int = 10_000, random_state: int = 42
) -> pd.DataFrame:
    """Generate a realistic synthetic credit dataset.

    Features are sampled from financially plausible distributions with coherent
    correlations (e.g. income rises with age and employment length). A latent
    creditworthiness score is then computed from a weighted combination of
    genuine risk drivers, and the binary target is drawn from it so that the
    resulting dataset contains a learnable signal plus realistic class imbalance.

    Parameters
    ----------
    n_samples:
        Number of applicant records to generate.
    random_state:
        Seed for reproducibility.

    Returns
    -------
    pd.DataFrame
        Synthetic credit dataset with the ``creditworthy`` target column.
    """
    rng = np.random.default_rng(random_state)

    # ---- Core demographic / financial drivers -----------------------------
    age = rng.normal(loc=42, scale=13, size=n_samples).clip(21, 75)
    employment_years = (age - 21) * rng.beta(2.2, 5.0, size=n_samples)
    employment_years = employment_years.clip(0, age - 21).round(1)

    credit_history_years = (age - 21) * rng.beta(1.8, 4.5, size=n_samples)
    credit_history_years = np.minimum(credit_history_years, age - 21).clip(0).round(1)

    # Income grows with age & employment, right-skewed (log-normal-ish).
    income_base = np.exp(rng.normal(loc=10.8, scale=0.55, size=n_samples))
    age_factor = 1.0 + (age - 40) * 0.008
    emp_factor = 1.0 + employment_years * 0.06
    annual_income = (income_base * age_factor * emp_factor).clip(15_000, 500_000).round(-2)

    # Total debt scales with income but with wide variation.
    debt_to_income_raw = rng.beta(1.5, 4.0, size=n_samples)  # 0..1ish
    total_debt = (annual_income * debt_to_income_raw).clip(0, 300_000).round(-2)

    # Loan amount is a share of income.
    loan_share = rng.beta(1.2, 5.0, size=n_samples)
    loan_amount = (annual_income * loan_share).clip(1_000, 150_000).round(-2)

    # Credit utilization 0..100%, tends higher when DTI is high.
    credit_utilization = (
        rng.beta(2.0, 4.0, size=n_samples) * 100
        + debt_to_income_raw * 25
    ).clip(0, 100).round(1)

    # Payment history score 300..850, correlated with responsible behavior.
    payment_history_score = (
        850
        - debt_to_income_raw * 180
        - (credit_utilization / 100) * 120
        - rng.normal(0, 60, size=n_samples)
    ).clip(300, 850).round(0)

    # Late payments: fewer for high payment-history-score borrowers.
    late_base = rng.poisson(lam=1.2, size=n_samples)
    late_payments_30d = (late_base * (1 - payment_history_score / 900)).clip(0).round(0).astype(int)
    late_payments_60d = (late_payments_30d * rng.beta(0.3, 3.0, size=n_samples)).round(0).astype(int)
    late_payments_90d = (late_payments_60d * rng.beta(0.2, 4.0, size=n_samples)).round(0).astype(int)

    open_credit_lines = (
        rng.poisson(lam=4.5, size=n_samples) + employment_years / 5
    ).clip(1, 25).round(0).astype(int)

    loan_purpose = rng.choice(LOAN_PURPOSES, size=n_samples, p=[0.30, 0.15, 0.12, 0.12, 0.10, 0.08, 0.06, 0.07])
    home_ownership = rng.choice(HOME_OWNERSHIP, size=n_samples, p=[0.45, 0.40, 0.15])

    df = pd.DataFrame({
        "annual_income": annual_income,
        "total_debt": total_debt,
        "payment_history_score": payment_history_score,
        "late_payments_30d": late_payments_30d,
        "late_payments_60d": late_payments_60d,
        "late_payments_90d": late_payments_90d,
        "credit_utilization": credit_utilization,
        "credit_history_years": credit_history_years,
        "open_credit_lines": open_credit_lines,
        "employment_years": employment_years,
        "loan_amount": loan_amount,
        "loan_purpose": loan_purpose,
        "home_ownership": home_ownership,
        "age": age.round(0),
    })

    # ---- Latent creditworthiness (learnable signal + noise) ---------------
    # Engineered risk indicators (computed here so they drive the target).
    dti = df["total_debt"] / df["annual_income"].replace(0, np.nan)
    lti = df["loan_amount"] / df["annual_income"].replace(0, np.nan)
    delinquency = (
        1.0 * df["late_payments_30d"]
        + 2.5 * df["late_payments_60d"]
        + 5.0 * df["late_payments_90d"]
    )
    credit_age_ratio = df["credit_history_years"] / (df["age"] - 20).replace(0, np.nan)

    # Weighted latent score: higher = more creditworthy.
    latent = (
        0.30 * (df["payment_history_score"] - 300) / 550
        - 0.25 * dti.clip(0, 2).fillna(0) / 2
        - 0.15 * credit_utilization / 100
        - 0.12 * lti.clip(0, 2).fillna(0) / 2
        - 0.10 * np.log1p(delinquency)
        + 0.08 * credit_age_ratio.clip(0, 1).fillna(0)
        + 0.05 * np.minimum(df["employment_years"] / 10, 1)
        - 0.05 * np.maximum(df["age"] - 60, 0) / 15
        + rng.normal(0, 0.25, size=n_samples)  # irreducible noise
    )

    # Map latent score to probability via sigmoid, tune for ~25% default rate.
    prob = 1 / (1 + np.exp(-(latent - 0.35) * 5))
    creditworthy = rng.binomial(1, prob).astype(int)

    df[TARGET_COLUMN] = creditworthy
    return df


def _validate_and_clean(df: pd.DataFrame) -> pd.DataFrame:
    """Ensure a user-supplied CSV contains the expected schema."""
    missing = [c for c in FEATURE_COLUMNS + [TARGET_COLUMN] if c not in df.columns]
    if missing:
        raise ValueError(f"Uploaded CSV is missing required columns: {missing}")
    return df[[c for c in FEATURE_COLUMNS + [TARGET_COLUMN] if c in df.columns]].copy()


if __name__ == "__main__":
    df = generate_synthetic_data()
    print(df.head())
    print(df.shape)
    print(df[TARGET_COLUMN].value_counts(normalize=True).round(3))
