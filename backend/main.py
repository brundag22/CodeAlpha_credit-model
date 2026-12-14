"""FastAPI backend for the Credit Scoring Model.

Loads the trained pipeline, SHAP explainer and benchmark metrics once on
startup and exposes:

  * GET  /api/health          - service + active model status
  * GET  /api/metrics         - model comparison table
  * POST /api/predict         - single-applicant score + SHAP factors
  * POST /api/predict/batch   - CSV batch scoring (rows + summary metrics)
"""


from __future__ import annotations
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ml"))
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator, model_validator
import shap

# ---------------------------------------------------------------------------
# Paths & artifact loading
# ---------------------------------------------------------------------------

BACKEND_DIR = Path(__file__).resolve().parent
ARTIFACT_DIR = (BACKEND_DIR / ".." / "ml" / "artifacts").resolve()
MODEL_PATH = ARTIFACT_DIR / "model.joblib"
EXPLAINER_PATH = ARTIFACT_DIR / "explainer.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"

# Raw feature order expected by the model / applicant payload.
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

NUMERIC_COLUMNS = [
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

CATEGORICAL_COLUMNS = ["loan_purpose", "home_ownership"]

# Credit score mapping: probability -> 300-850 scale.
SCORE_MIN = 300
SCORE_MAX = 850
SCORE_SPAN = SCORE_MAX - SCORE_MIN

# Risk tier thresholds on the 300-850 score.
RISK_TIER_THRESHOLDS = [
    (720, "Low Risk"),
    (650, "Moderate Risk"),
    (0, "High Risk"),
]


def _load_artifacts() -> Dict[str, Any]:
    """Load model, explainer and metrics. Raises a clear error if missing."""
    missing = [
        str(p) for p in (MODEL_PATH, EXPLAINER_PATH, METRICS_PATH) if not p.exists()
    ]
    if missing:
        raise FileNotFoundError(
            "Missing ML artifact(s): "
            + ", ".join(missing)
            + ". Run `ml/train.py` first to generate artifacts."
        )

    pipeline = joblib.load(MODEL_PATH)
    explainer = joblib.load(EXPLAINER_PATH)
    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        metrics = json.load(f)
    return {"pipeline": pipeline, "explainer": explainer, "metrics": metrics}


ARTIFACTS = _load_artifacts()
PIPELINE = ARTIFACTS["pipeline"]
EXPLAINER = ARTIFACTS["explainer"]
METRICS = ARTIFACTS["metrics"]
BEST_MODEL_NAME = METRICS.get("best_model", "Unknown")
PROCESSED_FEATURE_NAMES = METRICS.get("processed_feature_names", [])

# Preprocessing step of the inference pipeline (used to build processed input
# for both prediction and SHAP).
PREPROCESSOR = PIPELINE.named_steps["preprocessing"]
CLASSIFIER = PIPELINE.named_steps["clf"]

# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Credit Scoring Model API",
    description="Predict creditworthiness with explainable SHAP factors.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------


class ApplicantInput(BaseModel):
    """Validated applicant financial data for a single prediction."""

    annual_income: float = Field(..., gt=0, le=10_000_000, description="Yearly income (USD)")
    total_debt: float = Field(..., ge=0, le=10_000_000, description="Total outstanding debt (USD)")
    payment_history_score: float = Field(..., ge=300, le=850, description="Payment history score (300-850)")
    late_payments_30d: float = Field(..., ge=0, le=50, description="Late payments in last 30 days")
    late_payments_60d: float = Field(..., ge=0, le=50, description="Late payments in last 60 days")
    late_payments_90d: float = Field(..., ge=0, le=50, description="Late payments in last 90 days")
    credit_utilization: float = Field(..., ge=0, le=100, description="Credit utilization percent (0-100)")
    credit_history_years: float = Field(..., ge=0, le=60, description="Credit history length in years")
    open_credit_lines: float = Field(..., ge=0, le=100, description="Number of open credit lines")
    employment_years: float = Field(..., ge=0, le=60, description="Years employed")
    loan_amount: float = Field(..., gt=0, le=5_000_000, description="Requested loan amount (USD)")
    loan_purpose: str = Field(..., description="Purpose of the loan")
    home_ownership: str = Field(..., description="Home ownership status")
    age: float = Field(..., ge=18, le=100, description="Applicant age")

    @model_validator(mode="after")
    def _check_consistency(self) -> "ApplicantInput":
        if self.total_debt > self.annual_income * 10:
            raise ValueError("total_debt is unrealistically high relative to annual_income")
        if self.loan_amount > self.annual_income * 20:
            raise ValueError("loan_amount is unrealistically high relative to annual_income")
        if self.credit_history_years > (self.age - 18):
            raise ValueError("credit_history_years cannot exceed (age - 18)")
        return self


class ShapFactor(BaseModel):
    feature: str
    shap_value: float
    direction: str  # "positive" | "negative"
    impact: str     # "boosts" | "lowers" | "neutral"


class PredictionOutput(BaseModel):
    credit_score: int
    creditworthy: bool
    risk_tier: str
    approval_probability: float
    shap_factors: List[ShapFactor]


class BatchSummary(BaseModel):
    total_rows: int
    approved_count: int
    declined_count: int
    approval_rate: float
    average_credit_score: float
    average_approval_probability: float


class BatchOutput(BaseModel):
    summary: BatchSummary
    rows: List[Dict[str, Any]]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _probability_to_score(probability: float) -> int:
    score = SCORE_MIN + float(probability) * SCORE_SPAN
    return int(min(max(round(score), SCORE_MIN), SCORE_MAX))


def _risk_tier(score: int) -> str:
    for threshold, label in RISK_TIER_THRESHOLDS:
        if score >= threshold:
            return label
    return "High Risk"


def _build_applicant_df(applicant: ApplicantInput) -> pd.DataFrame:
    record = {c: getattr(applicant, c) for c in FEATURE_COLUMNS}
    return pd.DataFrame([record], columns=FEATURE_COLUMNS)


def _extract_shap_factors(
    processed_input: pd.DataFrame, shap_values: np.ndarray
) -> List[ShapFactor]:
    """Return top-5 SHAP drivers for a single applicant."""
    # SHAP versions/explainers can return an Explanation, a list, or arrays
    # shaped (1, n_features), (1, n_features, 2), or (2, 1, n_features).
    # Normalize all supported forms to one numeric scalar per feature.
    raw_values = getattr(shap_values, "values", shap_values)
    values = np.asarray(raw_values)
    feature_count = len(processed_input.columns)

    if values.ndim == 3:
        if values.shape[-1] == 2 and values.shape[1] == feature_count:
            values = values[0, :, 1]
        elif values.shape[0] == 2 and values.shape[2] == feature_count:
            values = values[1, 0, :]
        elif values.shape[0] == 1:
            values = values[0]
    elif values.ndim == 2:
        if values.shape[0] == 2 and values.shape[1] == feature_count:
            values = values[1]
        else:
            values = values[0]

    values = np.asarray(values, dtype=float).reshape(-1)
    if len(values) != feature_count:
        raise ValueError(
            f"Unexpected SHAP output shape {np.asarray(raw_values).shape}; "
            f"expected {feature_count} feature contributions."
        )

    feature_names = list(processed_input.columns)

    contributions = list(zip(feature_names, values))
    contributions.sort(key=lambda item: float(np.abs(item[1])), reverse=True)
    top5 = contributions[:5]

    factors: List[ShapFactor] = []
    for feature, value in top5:
        value = float(value)
        direction = "positive" if value > 0 else ("negative" if value < 0 else "neutral")
        impact = "boosts" if value > 0 else ("lowers" if value < 0 else "neutral")
        factors.append(
            ShapFactor(
                feature=feature,
                shap_value=round(value, 4),
                direction=direction,
                impact=impact,
            )
        )
    return factors


def _score_applicant_df(applicant_df: pd.DataFrame) -> Dict[str, Any]:
    """Run preprocessing + prediction + SHAP for a single-applicant DataFrame."""
    processed_input = PREPROCESSOR.transform(applicant_df)

    probability = float(CLASSIFIER.predict_proba(processed_input)[:, 1][0])
    credit_score = _probability_to_score(probability)
    creditworthy = probability >= 0.5
    risk_tier = _risk_tier(credit_score)

    shap_values = EXPLAINER(processed_input)
    factors = _extract_shap_factors(processed_input, shap_values)

    return {
        "credit_score": credit_score,
        "creditworthy": bool(creditworthy),
        "risk_tier": risk_tier,
        "approval_probability": round(probability * 100, 2),
        "shap_factors": [f.model_dump() for f in factors],
    }


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------


@app.get("/api/health", tags=["Health"])
def health() -> Dict[str, Any]:
    """Service and active model status."""
    return {
        "status": "ok",
        "model_loaded": PIPELINE is not None,
        "explainer_loaded": EXPLAINER is not None,
        "active_model": BEST_MODEL_NAME,
        "artifacts_dir": str(ARTIFACT_DIR),
    }


@app.get("/api/metrics", tags=["Metrics"])
def metrics() -> Dict[str, Any]:
    """Full comparison table of all trained models."""
    models_payload = {}
    for name, m in METRICS.get("models", {}).items():
        models_payload[name] = {
            "precision": m.get("precision"),
            "recall": m.get("recall"),
            "f1_score": m.get("f1_score"),
            "roc_auc": m.get("roc_auc"),
            "accuracy": m.get("accuracy"),
            "confusion_matrix": m.get("confusion_matrix"),
        }
    return {
        "best_model": BEST_MODEL_NAME,
        "models": models_payload,
    }


@app.post("/api/predict", response_model=PredictionOutput, tags=["Prediction"])
def predict(applicant: ApplicantInput) -> PredictionOutput:
    """Score a single applicant and return top-5 SHAP explainability factors."""
    try:
        applicant_df = _build_applicant_df(applicant)
        result = _score_applicant_df(applicant_df)
        return PredictionOutput(**result)
    except Exception as exc:  # pragma: no cover - surfaced to client
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/predict/batch", response_model=BatchOutput, tags=["Prediction"])
async def predict_batch(file: UploadFile = File(...)) -> BatchOutput:
    """Score a CSV of applicants; returns scored rows plus summary metrics."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file.")

    try:
        contents = await file.read()
        df = pd.read_csv(pd.io.common.BytesIO(contents))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to read CSV: {exc}")

    missing = [c for c in FEATURE_COLUMNS if c not in df.columns]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"CSV is missing required columns: {', '.join(missing)}",
        )

    input_df = df[FEATURE_COLUMNS].copy()

    # Coerce numerics; categoricals stay as strings.
    for col in NUMERIC_COLUMNS:
        input_df[col] = pd.to_numeric(input_df[col], errors="coerce")

    if input_df[NUMERIC_COLUMNS].isna().any().any():
        raise HTTPException(
            status_code=400,
            detail="CSV contains invalid or missing numeric values.",
        )

    try:
        processed = PREPROCESSOR.transform(input_df)
        probabilities = CLASSIFIER.predict_proba(processed)[:, 1]
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Scoring failed: {exc}")

    scores = [_probability_to_score(p) for p in probabilities]
    creditworthy = [bool(p >= 0.5) for p in probabilities]
    risk_tiers = [_risk_tier(s) for s in scores]

    rows: List[Dict[str, Any]] = []
    for i in range(len(df)):
        row = input_df.iloc[i].to_dict()
        row.update({
            "credit_score": int(scores[i]),
            "creditworthy": creditworthy[i],
            "risk_tier": risk_tiers[i],
            "approval_probability": round(float(probabilities[i]) * 100, 2),
        })
        rows.append(row)

    total = len(rows)
    approved = sum(1 for r in rows if r["creditworthy"])
    declined = total - approved
    avg_score = float(np.mean(scores)) if total else 0.0
    avg_prob = float(np.mean(probabilities)) if total else 0.0

    summary = BatchSummary(
        total_rows=total,
        approved_count=approved,
        declined_count=declined,
        approval_rate=round(approved / total * 100, 2) if total else 0.0,
        average_credit_score=round(avg_score, 1),
        average_approval_probability=round(avg_prob * 100, 2),
    )

    return BatchOutput(summary=summary, rows=rows)


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
