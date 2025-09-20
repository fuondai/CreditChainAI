from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, List, Any, Optional
import joblib
import json
import numpy as np
import pandas as pd
import logging
from datetime import datetime
import os

# Configure logging (lower level in production)
env = os.getenv("NODE_ENV", os.getenv("PY_ENV", "development"))
log_level = logging.INFO if env != "production" else logging.WARNING
logging.basicConfig(level=log_level)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="CreditChain AI Service",
    description="AI-powered credit scoring with explainable predictions",
    version="1.0.0"
)

# CORS middleware (read allowed origins from env)
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
if allowed_origins_env.strip() == "*":
    allow_origins = ["*"]
else:
    allow_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables for model artifacts
model_artifacts = None
shap_cache = None

class UserData(BaseModel):
    sms_transactions: List[Dict[str, Any]]
    social_posts: List[Dict[str, Any]]
    ecommerce_orders: List[Dict[str, Any]]
    user_id: Optional[str] = None
    wallet_address: Optional[str] = None

class PredictionRequest(BaseModel):
    user_data: UserData
    explain: bool = True

class TopFeature(BaseModel):
    feature: str
    value: float
    importance: float

class PredictionResponse(BaseModel):
    credit_score: float
    confidence: float
    risk_category: str
    top_features: List[TopFeature]
    explanation: Optional[Dict[str, Any]] = None
    processing_time_ms: float

def load_model_artifacts():
    """Load trained model and preprocessing artifacts"""
    global model_artifacts, shap_cache
    
    try:
        if os.path.exists('creditchain_model.pkl'):
            model_artifacts = joblib.load('creditchain_model.pkl')
            logger.info("Model artifacts loaded successfully")
        else:
            logger.warning("Model file not found, using dummy model")
            return False
        
        if os.path.exists('shap_cache.json'):
            with open('shap_cache.json', 'r') as f:
                shap_cache = json.load(f)
            logger.info("SHAP cache loaded successfully")
        
        return True
    except Exception as e:
        logger.error(f"Error loading model artifacts: {e}")
        return False

def extract_features(user_data: UserData) -> Dict[str, float]:
    """Extract numerical features from user data"""
    features = {}
    
    # Convert to dict if needed
    if hasattr(user_data, 'dict'):
        data = user_data.dict()
    else:
        data = user_data
    
    # Basic counts
    features['num_sms_transactions'] = len(data['sms_transactions'])
    features['num_social_posts'] = len(data['social_posts'])
    features['num_ecommerce_orders'] = len(data['ecommerce_orders'])
    
    # SMS transaction features
    sms_amounts = [tx['amount'] for tx in data['sms_transactions']]
    if sms_amounts:
        features['total_income'] = sum([amt for amt in sms_amounts if amt > 0])
        features['total_expense'] = abs(sum([amt for amt in sms_amounts if amt < 0]))
        features['income_expense_ratio'] = features['total_income'] / max(features['total_expense'], 1)
        features['avg_transaction_amount'] = np.mean([abs(amt) for amt in sms_amounts])
        features['transaction_volatility'] = np.std([abs(amt) for amt in sms_amounts])
        
        # Transaction type distribution
        tx_types = [tx['type'] for tx in data['sms_transactions']]
        for tx_type in ['salary', 'expense', 'transfer_in', 'transfer_out', 'bill_payment']:
            features[f'tx_type_{tx_type}_ratio'] = tx_types.count(tx_type) / len(tx_types)
    else:
        for key in ['total_income', 'total_expense', 'income_expense_ratio', 
                   'avg_transaction_amount', 'transaction_volatility']:
            features[key] = 0
        for tx_type in ['salary', 'expense', 'transfer_in', 'transfer_out', 'bill_payment']:
            features[f'tx_type_{tx_type}_ratio'] = 0
    
    # Social media sentiment features
    sentiments = [post['sentiment'] for post in data['social_posts']]
    if sentiments:
        sentiment_scores = {'positive': 1, 'neutral': 0, 'negative': -1}
        features['avg_sentiment'] = np.mean([sentiment_scores[s] for s in sentiments])
        features['positive_sentiment_ratio'] = sentiments.count('positive') / len(sentiments)
        features['negative_sentiment_ratio'] = sentiments.count('negative') / len(sentiments)
    else:
        features['avg_sentiment'] = 0
        features['positive_sentiment_ratio'] = 0
        features['negative_sentiment_ratio'] = 0
    
    # E-commerce features
    ecom_amounts = [order['amount'] for order in data['ecommerce_orders']]
    if ecom_amounts:
        features['total_ecom_spending'] = sum(ecom_amounts)
        features['avg_order_value'] = np.mean(ecom_amounts)
        features['ecom_spending_volatility'] = np.std(ecom_amounts)
        
        # Payment method distribution
        payment_methods = [order['payment_method'] for order in data['ecommerce_orders']]
        for method in ['credit_card', 'debit_card', 'bank_transfer', 'cash_on_delivery']:
            features[f'payment_{method}_ratio'] = payment_methods.count(method) / len(payment_methods)
        
        # Category distribution
        categories = [order['category'] for order in data['ecommerce_orders']]
        for category in ['groceries', 'electronics', 'clothing', 'dining', 'transportation', 'entertainment']:
            features[f'category_{category}_ratio'] = categories.count(category) / len(categories)
    else:
        for key in ['total_ecom_spending', 'avg_order_value', 'ecom_spending_volatility']:
            features[key] = 0
        for method in ['credit_card', 'debit_card', 'bank_transfer', 'cash_on_delivery']:
            features[f'payment_{method}_ratio'] = 0
        for category in ['groceries', 'electronics', 'clothing', 'dining', 'transportation', 'entertainment']:
            features[f'category_{category}_ratio'] = 0
    
    # Derived features
    if features['total_income'] > 0:
        features['ecom_to_income_ratio'] = features['total_ecom_spending'] / features['total_income']
        features['expense_to_income_ratio'] = features['total_expense'] / features['total_income']
    else:
        features['ecom_to_income_ratio'] = 0
        features['expense_to_income_ratio'] = 0
    
    return features

def get_risk_category(credit_score: float) -> str:
    """Convert credit score to risk category"""
    if credit_score >= 750:
        return 'low'
    elif credit_score >= 650:
        return 'medium'
    else:
        return 'high'

def calculate_confidence(prediction: float, feature_values: Dict[str, float]) -> float:
    """Calculate prediction confidence based on feature consistency"""
    # Simple confidence calculation based on feature ranges
    confidence_factors = []
    
    # Income stability
    if feature_values.get('income_expense_ratio', 0) > 1.5:
        confidence_factors.append(0.9)
    elif feature_values.get('income_expense_ratio', 0) > 1.0:
        confidence_factors.append(0.7)
    else:
        confidence_factors.append(0.5)
    
    # Data completeness
    data_completeness = (
        min(feature_values.get('num_sms_transactions', 0) / 30, 1.0) * 0.4 +
        min(feature_values.get('num_social_posts', 0) / 10, 1.0) * 0.3 +
        min(feature_values.get('num_ecommerce_orders', 0) / 20, 1.0) * 0.3
    )
    confidence_factors.append(data_completeness)
    
    # Sentiment consistency
    sentiment_score = feature_values.get('avg_sentiment', 0)
    if abs(sentiment_score) > 0.5:
        confidence_factors.append(0.8)
    else:
        confidence_factors.append(0.6)
    
    return min(np.mean(confidence_factors), 0.95)

def get_top_features(feature_values: Dict[str, float], feature_names: List[str], n_top: int = 5) -> List[Dict[str, float]]:
    """Get top contributing features"""
    if not model_artifacts or 'best_model' not in model_artifacts:
        return []
    
    model = model_artifacts['best_model']
    
    # Get feature importance if available
    if hasattr(model, 'feature_importances_'):
        importance_dict = dict(zip(feature_names, model.feature_importances_))
        
        # Sort by importance and get top features
        sorted_features = sorted(importance_dict.items(), key=lambda x: x[1], reverse=True)[:n_top]
        
        top_features = []
        for feature_name, importance in sorted_features:
            if feature_name in feature_values:
                top_features.append(TopFeature(
                    feature=feature_name,
                    value=feature_values[feature_name],
                    importance=float(importance)
                ))
        
        return top_features
    
    # Fallback: return features with highest absolute values
    sorted_by_value = sorted(feature_values.items(), key=lambda x: abs(x[1]), reverse=True)[:n_top]
    return [TopFeature(feature=name, value=value, importance=1.0) for name, value in sorted_by_value]

@app.on_event("startup")
async def startup_event():
    """Load model on startup"""
    success = load_model_artifacts()
    if not success:
        logger.warning("Running in demo mode without trained model")

@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "service": "CreditChain AI",
        "status": "healthy",
        "model_loaded": model_artifacts is not None,
        "timestamp": datetime.now().isoformat()
    }

@app.get("/health")
async def health_check():
    """Detailed health check"""
    return {
        "status": "healthy",
        "model_loaded": model_artifacts is not None,
        "shap_cache_loaded": shap_cache is not None,
        "timestamp": datetime.now().isoformat()
    }

@app.post("/predict", response_model=PredictionResponse)
async def predict_credit_score(request: PredictionRequest):
    """Predict credit score for user data"""
    start_time = datetime.now()
    
    try:
        # Extract features
        feature_values = extract_features(request.user_data)
        
        if model_artifacts is None:
            # Demo mode - return mock prediction
            mock_score = 650 + (hash(str(feature_values)) % 200)
            return PredictionResponse(
                credit_score=float(mock_score),
                confidence=0.85,
                risk_category=get_risk_category(mock_score),
                top_features=[
                    TopFeature(feature="income_expense_ratio", value=feature_values.get('income_expense_ratio', 1.2), importance=0.25),
                    TopFeature(feature="avg_sentiment", value=feature_values.get('avg_sentiment', 0.1), importance=0.20),
                    TopFeature(feature="total_income", value=feature_values.get('total_income', 25000000), importance=0.18)
                ],
                explanation={"mode": "demo", "message": "Using mock prediction"},
                processing_time_ms=(datetime.now() - start_time).total_seconds() * 1000
            )
        
        # Prepare features for prediction
        feature_names = model_artifacts['feature_names']
        scaler = model_artifacts['scaler']
        model = model_artifacts['best_model']
        
        # Create feature vector in correct order
        feature_vector = []
        for name in feature_names:
            feature_vector.append(feature_values.get(name, 0))
        
        # Scale features
        feature_array = np.array(feature_vector).reshape(1, -1)
        feature_scaled = scaler.transform(feature_array)
        
        # Make prediction
        prediction = model.predict(feature_scaled)[0]
        
        # Ensure prediction is in valid range
        credit_score = max(300, min(850, float(prediction)))
        
        # Calculate confidence
        confidence = calculate_confidence(credit_score, feature_values)
        
        # Get risk category
        risk_category = get_risk_category(credit_score)
        
        # Get top contributing features
        top_features = get_top_features(feature_values, feature_names)
        
        # Prepare explanation
        explanation = None
        if request.explain and shap_cache:
            explanation = {
                "method": "SHAP",
                "available": True,
                "message": "SHAP values cached for visualization"
            }
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        return PredictionResponse(
            credit_score=credit_score,
            confidence=confidence,
            risk_category=risk_category,
            top_features=top_features,
            explanation=explanation,
            processing_time_ms=processing_time
        )
        
    except Exception as e:
        logger.error(f"Prediction error: {e}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")

@app.post("/prepare")
async def prepare_features(user_data: UserData):
    """Extract and return features from raw user data"""
    try:
        features = extract_features(user_data)
        return {
            "features": features,
            "feature_count": len(features),
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        logger.error(f"Feature extraction error: {e}")
        raise HTTPException(status_code=500, detail=f"Feature extraction failed: {str(e)}")

@app.get("/model/info")
async def get_model_info():
    """Get model information and performance metrics"""
    if model_artifacts is None:
        return {"status": "no_model", "message": "Model not loaded"}
    
    performance = model_artifacts.get('model_performance', {})
    
    return {
        "model_loaded": True,
        "feature_count": len(model_artifacts.get('feature_names', [])),
        "performance": performance,
        "shap_available": shap_cache is not None
    }

@app.post("/upload")
async def upload_user_data(file: UploadFile = File(...)):
    """Upload user data from JSON file"""
    try:
        content = await file.read()
        user_data_dict = json.loads(content.decode('utf-8'))
        
        # Validate and convert to UserData
        user_data = UserData(**user_data_dict)
        
        # Extract features
        features = extract_features(user_data)
        
        response = {
            "status": "success",
            "filename": file.filename,
            "features_extracted": len(features)
        }
        # Avoid echoing full user data payload in production
        if env != "production":
            response["user_data"] = user_data_dict
        return response
        
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON file")
    except Exception as e:
        logger.error(f"Upload error: {e}")
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
