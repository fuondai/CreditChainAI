import json
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_squared_error, r2_score, mean_absolute_error
import xgboost as xgb
import lightgbm as lgb
import joblib
import shap
import matplotlib.pyplot as plt
import seaborn as sns
from datetime import datetime
import warnings
warnings.filterwarnings('ignore')

def extract_features(user_data):
    """Extract numerical features from user data"""
    features = {}
    
    # Basic counts
    features['num_sms_transactions'] = len(user_data['sms_transactions'])
    features['num_social_posts'] = len(user_data['social_posts'])
    features['num_ecommerce_orders'] = len(user_data['ecommerce_orders'])
    
    # SMS transaction features
    sms_amounts = [tx['amount'] for tx in user_data['sms_transactions']]
    if sms_amounts:
        features['total_income'] = sum([amt for amt in sms_amounts if amt > 0])
        features['total_expense'] = abs(sum([amt for amt in sms_amounts if amt < 0]))
        features['income_expense_ratio'] = features['total_income'] / max(features['total_expense'], 1)
        features['avg_transaction_amount'] = np.mean([abs(amt) for amt in sms_amounts])
        features['transaction_volatility'] = np.std([abs(amt) for amt in sms_amounts])
        
        # Transaction type distribution
        tx_types = [tx['type'] for tx in user_data['sms_transactions']]
        for tx_type in ['salary', 'expense', 'transfer_in', 'transfer_out', 'bill_payment']:
            features[f'tx_type_{tx_type}_ratio'] = tx_types.count(tx_type) / len(tx_types)
    else:
        for key in ['total_income', 'total_expense', 'income_expense_ratio', 
                   'avg_transaction_amount', 'transaction_volatility']:
            features[key] = 0
        for tx_type in ['salary', 'expense', 'transfer_in', 'transfer_out', 'bill_payment']:
            features[f'tx_type_{tx_type}_ratio'] = 0
    
    # Social media sentiment features
    sentiments = [post['sentiment'] for post in user_data['social_posts']]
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
    ecom_amounts = [order['amount'] for order in user_data['ecommerce_orders']]
    if ecom_amounts:
        features['total_ecom_spending'] = sum(ecom_amounts)
        features['avg_order_value'] = np.mean(ecom_amounts)
        features['ecom_spending_volatility'] = np.std(ecom_amounts)
        
        # Payment method distribution
        payment_methods = [order['payment_method'] for order in user_data['ecommerce_orders']]
        for method in ['credit_card', 'debit_card', 'bank_transfer', 'cash_on_delivery']:
            features[f'payment_{method}_ratio'] = payment_methods.count(method) / len(payment_methods)
        
        # Category distribution
        categories = [order['category'] for order in user_data['ecommerce_orders']]
        unique_categories = set(categories)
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

def prepare_dataset(data_file):
    """Prepare dataset for training"""
    with open(data_file, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    features_list = []
    targets = []
    
    for user in data:
        features = extract_features(user)
        features_list.append(features)
        targets.append(user['credit_score'])
    
    # Convert to DataFrame
    df = pd.DataFrame(features_list)
    
    # Handle any remaining NaN values
    df = df.fillna(0)
    
    return df, np.array(targets)

def train_ensemble_model(X_train, y_train, X_val, y_val):
    """Train ensemble of XGBoost and LightGBM"""
    
    # XGBoost model
    xgb_model = xgb.XGBRegressor(
        n_estimators=100,
        max_depth=6,
        learning_rate=0.1,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        n_jobs=-1
    )
    
    # LightGBM model
    lgb_model = lgb.LGBMRegressor(
        n_estimators=100,
        max_depth=6,
        learning_rate=0.1,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        n_jobs=-1,
        verbose=-1
    )
    
    # Gradient Boosting model
    gb_model = GradientBoostingRegressor(
        n_estimators=100,
        max_depth=6,
        learning_rate=0.1,
        subsample=0.8,
        random_state=42
    )
    
    print("Training XGBoost...")
    xgb_model.fit(X_train, y_train)
    
    print("Training LightGBM...")
    lgb_model.fit(X_train, y_train)
    
    print("Training Gradient Boosting...")
    gb_model.fit(X_train, y_train)
    
    # Predictions
    xgb_pred = xgb_model.predict(X_val)
    lgb_pred = lgb_model.predict(X_val)
    gb_pred = gb_model.predict(X_val)
    
    # Ensemble prediction (weighted average)
    ensemble_pred = 0.4 * xgb_pred + 0.3 * lgb_pred + 0.3 * gb_pred
    
    # Evaluate individual models
    models = {'XGBoost': xgb_pred, 'LightGBM': lgb_pred, 'GradientBoosting': gb_pred, 'Ensemble': ensemble_pred}
    
    print("\nModel Performance:")
    best_model_name = None
    best_r2 = -float('inf')
    
    for name, pred in models.items():
        mse = mean_squared_error(y_val, pred)
        mae = mean_absolute_error(y_val, pred)
        r2 = r2_score(y_val, pred)
        
        print(f"{name}:")
        print(f"  MSE: {mse:.2f}")
        print(f"  MAE: {mae:.2f}")
        print(f"  R²: {r2:.4f}")
        
        if r2 > best_r2:
            best_r2 = r2
            best_model_name = name
    
    print(f"\nBest model: {best_model_name} (R² = {best_r2:.4f})")
    
    # Return the best individual model for SHAP analysis
    if best_model_name == 'XGBoost':
        return xgb_model, {'xgb': xgb_model, 'lgb': lgb_model, 'gb': gb_model}
    elif best_model_name == 'LightGBM':
        return lgb_model, {'xgb': xgb_model, 'lgb': lgb_model, 'gb': gb_model}
    else:
        return gb_model, {'xgb': xgb_model, 'lgb': lgb_model, 'gb': gb_model}

def analyze_feature_importance(model, feature_names, X_sample):
    """Analyze feature importance using SHAP"""
    print("\nAnalyzing feature importance...")
    
    # Create SHAP explainer
    if hasattr(model, 'predict'):
        explainer = shap.Explainer(model, X_sample[:100])  # Use sample for speed
        shap_values = explainer(X_sample[:20])  # Explain first 20 samples
        
        # Save SHAP values for later use
        shap_data = {
            'shap_values': shap_values.values.tolist(),
            'base_values': shap_values.base_values.tolist(),
            'feature_names': feature_names
        }
        
        with open('shap_cache.json', 'w') as f:
            json.dump(shap_data, f)
        
        # Feature importance plot
        plt.figure(figsize=(10, 8))
        shap.summary_plot(shap_values, X_sample[:20], feature_names=feature_names, show=False)
        plt.tight_layout()
        plt.savefig('feature_importance.png', dpi=300, bbox_inches='tight')
        plt.close()
        
        print("SHAP analysis completed and cached.")
    
    # Traditional feature importance
    if hasattr(model, 'feature_importances_'):
        importance_df = pd.DataFrame({
            'feature': feature_names,
            'importance': model.feature_importances_
        }).sort_values('importance', ascending=False)
        
        print("\nTop 10 Most Important Features:")
        print(importance_df.head(10).to_string(index=False))
        
        return importance_df
    
    return None

def main():
    print("Loading training data...")
    X_train_full, y_train_full = prepare_dataset('../data/train.json')
    
    print("Loading test data...")
    X_test, y_test = prepare_dataset('../data/test.json')
    
    print(f"Training set: {X_train_full.shape}")
    print(f"Test set: {X_test.shape}")
    print(f"Number of features: {X_train_full.shape[1]}")
    
    # Split training data for validation
    X_train, X_val, y_train, y_val = train_test_split(
        X_train_full, y_train_full, test_size=0.2, random_state=42
    )
    
    # Feature scaling
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_val_scaled = scaler.transform(X_val)
    X_test_scaled = scaler.transform(X_test)
    
    # Train ensemble model
    best_model, all_models = train_ensemble_model(X_train_scaled, y_train, X_val_scaled, y_val)
    
    # Final test evaluation
    test_pred = best_model.predict(X_test_scaled)
    test_mse = mean_squared_error(y_test, test_pred)
    test_mae = mean_absolute_error(y_test, test_pred)
    test_r2 = r2_score(y_test, test_pred)
    
    print(f"\nFinal Test Performance:")
    print(f"MSE: {test_mse:.2f}")
    print(f"MAE: {test_mae:.2f}")
    print(f"R²: {test_r2:.4f}")
    
    # Feature importance analysis
    feature_names = X_train.columns.tolist()
    importance_df = analyze_feature_importance(best_model, feature_names, X_val_scaled)
    
    # Save models and preprocessing
    model_artifacts = {
        'best_model': best_model,
        'all_models': all_models,
        'scaler': scaler,
        'feature_names': feature_names,
        'model_performance': {
            'test_mse': test_mse,
            'test_mae': test_mae,
            'test_r2': test_r2
        }
    }
    
    joblib.dump(model_artifacts, 'creditchain_model.pkl')
    
    if importance_df is not None:
        importance_df.to_csv('feature_importance.csv', index=False)
    
    print("\nModel training completed!")
    print("Saved: creditchain_model.pkl, shap_cache.json, feature_importance.png")
    
    # Create a simple prediction example
    sample_prediction = {
        'input_features': X_test.iloc[0].to_dict(),
        'predicted_score': float(test_pred[0]),
        'actual_score': float(y_test[0]),
        'feature_names': feature_names
    }
    
    with open('sample_prediction.json', 'w') as f:
        json.dump(sample_prediction, f, indent=2)
    
    print("Sample prediction saved for API testing.")

if __name__ == "__main__":
    main()
