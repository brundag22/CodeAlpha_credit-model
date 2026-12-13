"""Feature engineering and preprocessing pipeline for the Credit Scoring Model.

Builds a leakage-free scikit-learn ``ColumnTransformer`` + ``Pipeline`` that:

* Engineers domain features (debt-to-income, loan-to-income, delinquency
  severity index, credit-age ratio).
* Imputes missing values, clips outliers, scales numerics
  (``StandardScaler``) and one-hot encodes categoricals
  (``OneHotEncoder(handle_unknown="ignore")``).

SMOTE is applied strictly *inside* training folds via
``imblearn.pipeline.Pipeline`` so it never leaks into validation/test data.
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, OneToOneFeatureMixin, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from data_loader import CATEGORICAL_FEATURES, NUMERIC_FEATURES

# ---------------------------------------------------------------------------
# Engineered feature names
# ---------------------------------------------------------------------------

ENGINEERED_NUMERIC = [
    "debt_to_income_ratio",
    "loan_to_income_ratio",
    "delinquency_severity_index",
    "credit_age_ratio",
]

ALL_NUMERIC = NUMERIC_FEATURES + ENGINEERED_NUMERIC


class FeatureEngineer(BaseEstimator, TransformerMixin):
    """Adds financial risk indicators to a raw applicant DataFrame."""

    def fit(self, X: pd.DataFrame, y=None) -> "FeatureEngineer":
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        df = X.copy()

        income = df["annual_income"].replace(0, np.nan)
        age_minus20 = (df["age"] - 20).replace(0, np.nan)

        # Debt-to-income ratio.
        df["debt_to_income_ratio"] = (df["total_debt"] / income).clip(0, 5)

        # Loan-to-income ratio.
        df["loan_to_income_ratio"] = (df["loan_amount"] / income).clip(0, 5)

        # Delinquency severity index: weighted late payments.
        df["delinquency_severity_index"] = (
            1.0 * df["late_payments_30d"]
            + 2.5 * df["late_payments_60d"]
            + 5.0 * df["late_payments_90d"]
        )

        # Credit-age ratio: how long credit history is relative to adult age.
        df["credit_age_ratio"] = (df["credit_history_years"] / age_minus20).clip(0, 1)

        # Impute any NaNs created by division-by-zero guards.
        df[ENGINEERED_NUMERIC] = df[ENGINEERED_NUMERIC].fillna(0)
        return df


class OutlierClipper(OneToOneFeatureMixin, TransformerMixin, BaseEstimator):
    """Clips numeric outliers to the 1st/99th percentile observed at fit time."""

    def __init__(self, lower: float = 0.01, upper: float = 0.99):
        self.lower = lower
        self.upper = upper
        self.bounds_: dict = {}

    def fit(self, X: pd.DataFrame, y=None) -> "OutlierClipper":
        X = pd.DataFrame(X)
        self.n_features_in_: int = X.shape[1]
        self.feature_names_in_: np.ndarray = np.asarray(X.columns, dtype=object)
        for col in X.columns:
            lo = X[col].quantile(self.lower)
            hi = X[col].quantile(self.upper)
            self.bounds_[col] = (lo, hi)
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        X = pd.DataFrame(X).copy()
        for col, (lo, hi) in self.bounds_.items():
            if col in X.columns:
                X[col] = X[col].clip(lo, hi)
        return X

    def fit_transform(self, X, y=None, **fit_params):
        return self.fit(X, y).transform(X)


# ---------------------------------------------------------------------------
# Preprocessor builders
# ---------------------------------------------------------------------------


def build_preprocessor() -> ColumnTransformer:
    """Build the fitted-on-training ``ColumnTransformer``.

    Numeric pipeline: impute (median) -> clip outliers -> standard scale.
    Categorical pipeline: impute (most frequent) -> one-hot encode
    (unknown categories ignored at inference).
    """
    numeric_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("clipper", OutlierClipper(lower=0.01, upper=0.99)),
        ("scaler", StandardScaler()),
    ])

    categorical_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ])

    preprocessor = ColumnTransformer([
        ("num", numeric_pipeline, ALL_NUMERIC),
        ("cat", categorical_pipeline, CATEGORICAL_FEATURES),
    ], remainder="drop", verbose_feature_names_out=False)

    return preprocessor


def split_train_test(
    df: pd.DataFrame, test_size: float = 0.2, random_state: int = 42
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.Series, pd.Series]:
    """Stratified train/test split on features and target."""
    from sklearn.model_selection import train_test_split

    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET_COLUMN] if TARGET_COLUMN in df.columns else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=y
    )
    return X_train, X_test, y_train, y_test


TARGET_COLUMN = "creditworthy"


def get_processed_feature_names(preprocessor: ColumnTransformer) -> list:
    """Return processed feature names in column order."""
    return list(preprocessor.get_feature_names_out())


def build_full_preprocessor() -> Pipeline:
    """Full preprocessing pipeline: feature engineering then ColumnTransformer.

    Set to pandas output so downstream steps (and SHAP) keep feature names.
    """
    column_transformer = build_preprocessor()
    column_transformer.set_output(transform="pandas")

    full = Pipeline([
        ("feature_engineer", FeatureEngineer()),
        ("column_transformer", column_transformer),
    ])
    # full.set_output(transform="pandas")
    return full
