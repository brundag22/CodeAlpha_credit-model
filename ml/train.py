"""Training, evaluation, and artifact export for the Credit Scoring Model.

Trains and compares Logistic Regression, Decision Tree, Random Forest, and
XGBoost. SMOTE is applied strictly *inside* training folds (via
``imblearn.pipeline.Pipeline``) so it never leaks into validation or test data.

Exports to ``/ml/artifacts/``:
  * ``model.joblib``   - full inference pipeline (preprocessing + best model)
  * ``explainer.joblib`` - SHAP explainer for the best model
  * ``metrics.json``   - benchmark results for all four models
"""

from __future__ import annotations

import json
import os
from typing import Dict, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    precision_recall_fscore_support,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline as SkPipeline
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
import shap

import data_loader as dl
from preprocess import (
    FeatureEngineer,
    build_full_preprocessor,
    build_preprocessor,
    get_processed_feature_names,
    split_train_test,
)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

ARTIFACT_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
MODEL_PATH = os.path.join(ARTIFACT_DIR, "model.joblib")
EXPLAINER_PATH = os.path.join(ARTIFACT_DIR, "explainer.joblib")
METRICS_PATH = os.path.join(ARTIFACT_DIR, "metrics.json")

RANDOM_STATE = 42
TEST_SIZE = 0.2
CV_FOLDS = 5
SHAP_BACKGROUND_ROWS = 200

MODELS = {
    "Logistic Regression": LogisticRegression(
        max_iter=2000, class_weight="balanced", random_state=RANDOM_STATE
    ),
    "Decision Tree": DecisionTreeClassifier(
        max_depth=None, class_weight="balanced", random_state=RANDOM_STATE
    ),
    "Random Forest": RandomForestClassifier(
        n_estimators=300,
        max_depth=None,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=RANDOM_STATE,
        n_jobs=-1,
    ),
    "XGBoost": XGBClassifier(
        n_estimators=400,
        max_depth=6,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=1.0,
        objective="binary:logistic",
        eval_metric="auc",
        n_jobs=-1,
        random_state=RANDOM_STATE,
    ),
}

CV_SCORING = {
    "accuracy": "accuracy",
    "precision": "precision",
    "recall": "recall",
    "f1": "f1",
    "roc_auc": "roc_auc",
}


# ---------------------------------------------------------------------------
# Training helpers
# ---------------------------------------------------------------------------


def build_training_pipeline(model) -> ImbPipeline:
    """Build an imblearn Pipeline: preprocessing -> SMOTE -> model.

    SMOTE is applied only on training folds during cross-validation and on the
    training split during fitting, never on held-out test data.
    """
    column_transformer = build_preprocessor()
    column_transformer.set_output(transform="pandas")
    return ImbPipeline([
        ("feature_engineer", FeatureEngineer()),
        ("column_transformer", column_transformer),
        ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=5)),
        ("clf", model),
    ])


def evaluate_model(model, X_test: pd.DataFrame, y_test: pd.Series) -> Dict:
    """Return held-out test metrics for a fitted model."""
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)[:, 1]

    precision, recall, f1, _ = precision_recall_fscore_support(
        y_test, y_pred, average="binary", zero_division=0
    )
    roc_auc = roc_auc_score(y_test, y_proba)
    accuracy = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred).tolist()

    return {
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "f1_score": round(float(f1), 4),
        "roc_auc": round(float(roc_auc), 4),
        "accuracy": round(float(accuracy), 4),
        "confusion_matrix": cm,
    }


def cross_validate_model(model, X_train: pd.DataFrame, y_train: pd.Series) -> Dict:
    """Cross-validate with SMOTE strictly inside folds; return mean/std."""
    cv = StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    pipeline = build_training_pipeline(model)
    results = cross_validate(
        pipeline,
        X_train,
        y_train,
        cv=cv,
        scoring=CV_SCORING,
        n_jobs=-1,
        error_score="raise",
    )
    return {
        key: {
            "mean": round(float(np.mean(vals)), 4),
            "std": round(float(np.std(vals)), 4),
        }
        for key, vals in results.items()
        if key.startswith("test_")
    }


# ---------------------------------------------------------------------------
# Main training entry point
# ---------------------------------------------------------------------------


def train(csv_path: str | None = None) -> Dict:
    """Run the full training benchmark and export artifacts.

    Returns the metrics dictionary (also written to ``metrics.json``).
    """
    os.makedirs(ARTIFACT_DIR, exist_ok=True)

    # ---- Load & split ------------------------------------------------------
    df = dl.load_data(csv_path)
    X_train, X_test, y_train, y_test = split_train_test(
        df, test_size=TEST_SIZE, random_state=RANDOM_STATE
    )

    # ---- Preprocess once (fit on train) for final inference pipeline -------
    full_preprocessor = build_full_preprocessor()
    full_preprocessor.fit(X_train)
    X_train_processed = full_preprocessor.transform(X_train)
    X_test_processed = full_preprocessor.transform(X_test)

    processed_feature_names = get_processed_feature_names(
        full_preprocessor.named_steps["column_transformer"]
    )

    # ---- Balance training data with SMOTE (fit only, never touches test) ---
    smote = SMOTE(random_state=RANDOM_STATE, k_neighbors=5)
    X_train_res, y_train_res = smote.fit_resample(X_train_processed, y_train)

    # ---- Train, cross-validate & evaluate each model -----------------------
    metrics: Dict[str, Dict] = {}
    trained_models: Dict[str, object] = {}

    for name, model in MODELS.items():
        # Cross-validation with SMOTE inside folds.
        cv_results = cross_validate_model(model, X_train, y_train)

        # Fit final model on SMOTE-balanced processed training data.
        model.fit(X_train_res, y_train_res)
        trained_models[name] = model

        # Held-out test evaluation.
        test_metrics = evaluate_model(model, X_test_processed, y_test)
        test_metrics["cross_validation"] = cv_results
        metrics[name] = test_metrics

    # ---- Select best model by held-out ROC-AUC -----------------------------
    best_name = max(metrics, key=lambda n: metrics[n]["roc_auc"])
    best_model = trained_models[best_name]

    # ---- Export inference pipeline: preprocessing + best model (no SMOTE) --
    inference_pipeline = SkPipeline([
        ("preprocessing", full_preprocessor),
        ("clf", best_model),
    ])
    joblib.dump(inference_pipeline, MODEL_PATH)

    # ---- Export SHAP explainer ---------------------------------------------
    background = X_train_processed.sample(
        n=min(SHAP_BACKGROUND_ROWS, len(X_train_processed)),
        random_state=RANDOM_STATE,
    )
    explainer = shap.Explainer(best_model, background)
    joblib.dump(explainer, EXPLAINER_PATH)

    # ---- Write metrics.json ------------------------------------------------
    report = {
        "best_model": best_name,
        "target": dl.TARGET_COLUMN,
        "feature_columns": dl.FEATURE_COLUMNS,
        "processed_feature_names": processed_feature_names,
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "models": metrics,
    }
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    # ---- Console summary ---------------------------------------------------
    print("=" * 60)
    print("Credit Scoring Model - Training Complete")
    print("=" * 60)
    for name, m in metrics.items():
        marker = " <-- BEST" if name == best_name else ""
        print(f"\n{name}{marker}")
        print(f"  ROC-AUC : {m['roc_auc']}")
        print(f"  Accuracy: {m['accuracy']}")
        print(f"  Precision: {m['precision']}")
        print(f"  Recall   : {m['recall']}")
        print(f"  F1-Score : {m['f1_score']}")
        print(f"  Confusion Matrix: {m['confusion_matrix']}")
        cv = m["cross_validation"]
        print(f"  CV ROC-AUC (mean+/-std): {cv['test_roc_auc']['mean']} +/- {cv['test_roc_auc']['std']}")
    print(f"\nBest model : {best_name}")
    print(f"Artifacts  : {ARTIFACT_DIR}")
    return report


if __name__ == "__main__":
    train()
