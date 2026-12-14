# CreditScore AI

A full-stack credit-scoring prototype with a React dashboard, FastAPI service, scikit-learn model pipeline, and SHAP explanations.

[![Deploy frontend to GitHub Pages](https://github.com/brundag22/CodeAlpha_credit-model/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/brundag22/CodeAlpha_credit-model/actions/workflows/deploy-pages.yml)

The project accepts an applicant's financial profile and returns a credit score from 300 to 850, a risk tier, an approval probability, and the main model factors behind the prediction. It also supports model benchmarking and batch CSV scoring.

> GitHub Pages hosts the React frontend only. The Python/Uvicorn API must run on a separate backend service for live predictions.

## Features

- Applicant assessment form with demo borrower presets
- Credit score gauge with low, moderate, and high-risk tiers
- SHAP-based explanation of the top prediction drivers
- Benchmark view for Logistic Regression, Decision Tree, Random Forest, and XGBoost
- Batch CSV scoring with summary statistics and CSV download
- FastAPI health, metrics, prediction, and batch-scoring endpoints
- Synthetic-data fallback for local model training when no CSV dataset is provided
- GitHub Actions workflow for deploying the Vite frontend to GitHub Pages

## Project structure

```text
.
├── backend/
│   ├── main.py                 # FastAPI application
│   └── requirements.txt        # API dependencies
├── frontend/
│   ├── src/                    # React application and UI components
│   ├── package.json
│   └── vite.config.js
├── ml/
│   ├── data_loader.py          # Dataset loading and synthetic data generation
│   ├── features.py             # Reusable feature definitions
│   ├── preprocess.py           # Feature engineering and preprocessing
│   ├── train.py                # Model training and evaluation
│   ├── requirements.txt        # ML dependencies
│   └── artifacts/              # Saved model, explainer, and metrics
└── .github/workflows/
    └── deploy-pages.yml        # Frontend deployment workflow
```

## Requirements

- Python 3.10 or newer
- Node.js 18 or newer
- npm

## Run locally

### 1. Install Python dependencies

From the repository root:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt -r ml/requirements.txt
```

On Windows PowerShell, activate the environment with:

```powershell
.venv\Scripts\Activate.ps1
```

### 2. Start the API

From the repository root:

```bash
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://localhost:8000`.

Interactive API documentation is available at:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

### 3. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`.

The Vite development server proxies `/api` requests to `http://localhost:8000`. To use another local API port, set:

```bash
VITE_API_PROXY_TARGET=http://localhost:8001 npm run dev
```

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Check service and artifact status |
| `GET` | `/api/metrics` | Return benchmark metrics for all trained models |
| `POST` | `/api/predict` | Score one applicant and return SHAP factors |
| `POST` | `/api/predict/batch` | Score applicants from an uploaded CSV |

### Single-applicant example

```bash
curl -X POST http://localhost:8000/api/predict \
  -H "Content-Type: application/json" \
  -d '{
    "annual_income": 120000,
    "total_debt": 18000,
    "payment_history_score": 810,
    "late_payments_30d": 0,
    "late_payments_60d": 0,
    "late_payments_90d": 0,
    "credit_utilization": 12,
    "credit_history_years": 12,
    "open_credit_lines": 7,
    "employment_years": 6,
    "loan_amount": 25000,
    "loan_purpose": "Debt Consolidation",
    "home_ownership": "Mortgage",
    "age": 41
  }'
```

A successful response contains a credit score, decision fields, and the top five SHAP factors in the `shap_factors` array.

### Batch CSV format

The batch endpoint requires these columns:

```text
annual_income,
total_debt,
payment_history_score,
late_payments_30d,
late_payments_60d,
late_payments_90d,
credit_utilization,
credit_history_years,
open_credit_lines,
employment_years,
loan_amount,
loan_purpose,
home_ownership,
age
```

Example request:

```bash
curl -X POST http://localhost:8000/api/predict/batch \
  -F "file=@applicants.csv"
```

## Train the model

The checked-in artifacts are ready for local API use. To retrain them:

```bash
source .venv/bin/activate
python ml/train.py
```

To train from a CSV file with the required feature columns and a `creditworthy` target column:

```bash
python -c "from ml.train import train; train('path/to/credit_data.csv')"
```

When no dataset is supplied, the loader generates a reproducible synthetic dataset with 10,000 rows. Training creates or replaces:

- `ml/artifacts/model.joblib`
- `ml/artifacts/explainer.joblib`
- `ml/artifacts/metrics.json`

The training pipeline performs feature engineering, missing-value imputation, outlier clipping, scaling, one-hot encoding, stratified splitting, SMOTE-based class balancing, cross-validation, and held-out evaluation.

## Model results

The current checked-in benchmark selects Logistic Regression by held-out ROC-AUC:

| Model | ROC-AUC | Accuracy | F1 score | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Logistic Regression | 0.558 | 0.533 | 0.450 | 0.379 | 0.554 |
| Decision Tree | 0.511 | 0.535 | 0.391 | 0.357 | 0.431 |
| Random Forest | 0.547 | 0.598 | 0.301 | 0.377 | 0.250 |
| XGBoost | 0.545 | 0.620 | 0.273 | 0.403 | 0.207 |

These figures come from the current synthetic training setup. They are useful for demonstrating the application flow, but they are not production credit-risk validation results.

## GitHub Pages deployment

The repository includes [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml), which builds `frontend/` and publishes `frontend/dist` to GitHub Pages.

### Enable Pages once

1. Open the repository **Settings** page.
2. Select **Pages** in the **Code and automation** section.
3. Set **Source** to **GitHub Actions**.
4. Run the **Deploy frontend to GitHub Pages** workflow from the Actions tab, or push a change to `main`.

The project-site URL will be:

```text
https://brundag22.github.io/CodeAlpha_credit-model/
```

The Vite configuration automatically uses `/CodeAlpha_credit-model/` as its production base path during GitHub Actions builds.

### Connect the deployed frontend to the API

GitHub Pages serves static HTML, CSS, and JavaScript. It does not run Uvicorn or Python code. Deploy the API separately, then add a repository variable named `VITE_API_BASE` containing the public API URL, for example:

```text
https://your-credit-api.example.com
```

The Pages workflow passes that variable to the Vite build. If it is not set, the deployed frontend can load, but its API calls will not have a production backend target.

## Development notes

- The API loads the serialized model and SHAP explainer from `ml/artifacts/` at startup.
- Unknown categorical values are ignored by the one-hot encoder.
- Individual predictions validate applicant ranges and cross-field consistency.
- SHAP output handling supports the array shapes returned by common SHAP versions.
- Local Vite development uses a proxy so browser requests can use relative `/api` paths.

## Current scope

This repository is an educational prototype. A production credit decisioning system would require validated real-world data, probability calibration, threshold and cost analysis, model monitoring, access controls, audit logging, fairness testing, and a documented model-governance process.
