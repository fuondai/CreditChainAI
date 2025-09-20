import json
import random
import numpy as np
from datetime import datetime, timedelta
from typing import List, Dict, Any

# Set seed for reproducibility
random.seed(42)
np.random.seed(42)

def generate_sms_transactions(user_id: int, num_transactions: int = 40) -> List[Dict]:
    """Generate synthetic SMS-like financial transactions"""
    transactions = []
    base_date = datetime.now() - timedelta(days=90)
    
    # User profile affects transaction patterns
    income_level = random.choice(['low', 'medium', 'high'])
    income_multiplier = {'low': 0.7, 'medium': 1.0, 'high': 1.5}[income_level]
    
    for i in range(num_transactions):
        transaction_date = base_date + timedelta(days=random.randint(0, 90))
        
        # Transaction types with different probabilities
        tx_type = random.choices(
            ['salary', 'expense', 'transfer_in', 'transfer_out', 'bill_payment'],
            weights=[0.1, 0.4, 0.2, 0.2, 0.1]
        )[0]
        
        # Amount based on transaction type and income level
        if tx_type == 'salary':
            amount = random.uniform(15000000, 50000000) * income_multiplier  # VND
        elif tx_type == 'expense':
            amount = -random.uniform(50000, 2000000) * income_multiplier
        elif tx_type == 'transfer_in':
            amount = random.uniform(100000, 5000000) * income_multiplier
        elif tx_type == 'transfer_out':
            amount = -random.uniform(100000, 3000000) * income_multiplier
        else:  # bill_payment
            amount = -random.uniform(200000, 1500000)
        
        transactions.append({
            'date': transaction_date.isoformat(),
            'amount': round(amount),
            'type': tx_type,
            'description': f"SMS: {tx_type.replace('_', ' ').title()} - {abs(amount):,.0f} VND"
        })
    
    return sorted(transactions, key=lambda x: x['date'])

def generate_social_posts(user_id: int, num_posts: int = 12) -> List[Dict]:
    """Generate synthetic social media posts with financial sentiment"""
    
    positive_posts = [
        "Just got my salary! Time to save for the future",
        "Finally paid off my credit card! Feeling financially free",
        "Investment portfolio looking good this month",
        "Managed to save 20% of my income this month",
        "Got a bonus at work! Hard work pays off"
    ]
    
    negative_posts = [
        "Bills are piling up this month",
        "Unexpected car repair cost me a fortune",
        "Credit card debt is getting out of hand",
        "Living paycheck to paycheck is exhausting",
        "Emergency fund is completely depleted"
    ]
    
    neutral_posts = [
        "Comparing different bank loan options",
        "Looking into investment opportunities",
        "Planning my monthly budget",
        "Researching insurance policies",
        "Thinking about changing banks"
    ]
    
    posts = []
    base_date = datetime.now() - timedelta(days=90)
    
    for i in range(num_posts):
        post_date = base_date + timedelta(days=random.randint(0, 90))
        
        # Sentiment distribution affects credit risk
        sentiment = random.choices(['positive', 'negative', 'neutral'], weights=[0.4, 0.3, 0.3])[0]
        
        if sentiment == 'positive':
            content = random.choice(positive_posts)
        elif sentiment == 'negative':
            content = random.choice(negative_posts)
        else:
            content = random.choice(neutral_posts)
        
        posts.append({
            'date': post_date.isoformat(),
            'content': content,
            'sentiment': sentiment,
            'platform': random.choice(['facebook', 'twitter', 'instagram'])
        })
    
    return sorted(posts, key=lambda x: x['date'])

def generate_ecommerce_activity(user_id: int, num_orders: int = 25) -> List[Dict]:
    """Generate synthetic e-commerce purchase history"""
    orders = []
    base_date = datetime.now() - timedelta(days=90)
    
    # Spending categories
    categories = [
        ('groceries', 200000, 800000),
        ('electronics', 1000000, 15000000),
        ('clothing', 300000, 2000000),
        ('dining', 100000, 500000),
        ('transportation', 50000, 300000),
        ('entertainment', 200000, 1000000)
    ]
    
    for i in range(num_orders):
        order_date = base_date + timedelta(days=random.randint(0, 90))
        category, min_amount, max_amount = random.choice(categories)
        amount = random.uniform(min_amount, max_amount)
        
        # Payment method affects risk profile
        payment_method = random.choices(
            ['credit_card', 'debit_card', 'bank_transfer', 'cash_on_delivery'],
            weights=[0.4, 0.3, 0.2, 0.1]
        )[0]
        
        orders.append({
            'date': order_date.isoformat(),
            'amount': round(amount),
            'category': category,
            'payment_method': payment_method,
            'merchant': f"{category.title()} Store {random.randint(1, 100)}"
        })
    
    return sorted(orders, key=lambda x: x['date'])

def calculate_credit_risk_label(user_data: Dict) -> Dict:
    """Calculate synthetic credit risk label based on behavioral patterns"""
    
    # Extract features for risk calculation
    sms_transactions = user_data['sms_transactions']
    social_posts = user_data['social_posts']
    ecommerce_orders = user_data['ecommerce_orders']
    
    # Income vs Expense ratio
    total_income = sum([tx['amount'] for tx in sms_transactions if tx['amount'] > 0])
    total_expense = abs(sum([tx['amount'] for tx in sms_transactions if tx['amount'] < 0]))
    income_expense_ratio = total_income / max(total_expense, 1)
    
    # Social sentiment score
    sentiment_scores = {'positive': 1, 'neutral': 0, 'negative': -1}
    avg_sentiment = np.mean([sentiment_scores[post['sentiment']] for post in social_posts])
    
    # Spending consistency (coefficient of variation)
    monthly_spending = {}
    for order in ecommerce_orders:
        month = order['date'][:7]  # YYYY-MM
        monthly_spending[month] = monthly_spending.get(month, 0) + order['amount']
    
    spending_values = list(monthly_spending.values())
    spending_cv = np.std(spending_values) / max(np.mean(spending_values), 1) if spending_values else 1
    
    # Credit card usage ratio
    credit_card_orders = [o for o in ecommerce_orders if o['payment_method'] == 'credit_card']
    credit_usage_ratio = len(credit_card_orders) / max(len(ecommerce_orders), 1)
    
    # Risk score calculation (0-1, higher = more risky)
    risk_factors = {
        'low_income_expense_ratio': max(0, 1 - income_expense_ratio / 2),  # Good if > 2
        'negative_sentiment': max(0, -avg_sentiment),  # Bad if negative
        'spending_volatility': min(1, spending_cv),  # Bad if high variance
        'high_credit_usage': credit_usage_ratio  # Bad if too dependent on credit
    }
    
    # Weighted risk score
    weights = {'low_income_expense_ratio': 0.4, 'negative_sentiment': 0.2, 
               'spending_volatility': 0.2, 'high_credit_usage': 0.2}
    
    risk_score = sum(risk_factors[factor] * weights[factor] for factor in risk_factors)
    
    # Convert to credit score (300-850 scale, higher = better)
    credit_score = max(300, min(850, 850 - (risk_score * 550)))
    
    # Risk category
    if credit_score >= 750:
        risk_category = 'low'
    elif credit_score >= 650:
        risk_category = 'medium'
    else:
        risk_category = 'high'
    
    return {
        'credit_score': round(credit_score),
        'risk_category': risk_category,
        'risk_factors': risk_factors,
        'features': {
            'income_expense_ratio': round(income_expense_ratio, 2),
            'avg_sentiment': round(avg_sentiment, 2),
            'spending_cv': round(spending_cv, 2),
            'credit_usage_ratio': round(credit_usage_ratio, 2),
            'total_income': total_income,
            'total_expense': total_expense,
            'num_transactions': len(sms_transactions),
            'num_social_posts': len(social_posts),
            'num_ecommerce_orders': len(ecommerce_orders)
        }
    }

def generate_user_dataset(num_users: int = 200) -> List[Dict]:
    """Generate complete synthetic dataset"""
    dataset = []
    
    print(f"Generating synthetic data for {num_users} users...")
    
    for user_id in range(1, num_users + 1):
        if user_id % 50 == 0:
            print(f"Generated {user_id}/{num_users} users...")
        
        # Generate user profile
        user_data = {
            'user_id': user_id,
            'wallet_address': f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
            'sms_transactions': generate_sms_transactions(user_id),
            'social_posts': generate_social_posts(user_id),
            'ecommerce_orders': generate_ecommerce_activity(user_id),
            'created_at': (datetime.now() - timedelta(days=random.randint(1, 365))).isoformat()
        }
        
        # Calculate risk label
        risk_data = calculate_credit_risk_label(user_data)
        user_data.update(risk_data)
        
        dataset.append(user_data)
    
    return dataset

def split_dataset(dataset: List[Dict], train_ratio: float = 0.8) -> tuple:
    """Split dataset into train and test sets"""
    random.shuffle(dataset)
    split_idx = int(len(dataset) * train_ratio)
    return dataset[:split_idx], dataset[split_idx:]

if __name__ == "__main__":
    # Generate dataset
    dataset = generate_user_dataset(200)
    train_data, test_data = split_dataset(dataset)
    
    # Save datasets
    with open('train.json', 'w', encoding='utf-8') as f:
        json.dump(train_data, f, indent=2, ensure_ascii=False)
    
    with open('test.json', 'w', encoding='utf-8') as f:
        json.dump(test_data, f, indent=2, ensure_ascii=False)
    
    # Generate sample for demo
    sample_user = random.choice(test_data)
    with open('sample_user.json', 'w', encoding='utf-8') as f:
        json.dump(sample_user, f, indent=2, ensure_ascii=False)
    
    print(f"Dataset generated successfully!")
    print(f"Train set: {len(train_data)} users")
    print(f"Test set: {len(test_data)} users")
    print(f"Sample user saved for demo")
    
    # Print statistics
    credit_scores = [user['credit_score'] for user in dataset]
    print(f"\nCredit Score Statistics:")
    print(f"Mean: {np.mean(credit_scores):.1f}")
    print(f"Std: {np.std(credit_scores):.1f}")
    print(f"Min: {min(credit_scores)}")
    print(f"Max: {max(credit_scores)}")
    
    risk_distribution = {}
    for user in dataset:
        risk_cat = user['risk_category']
        risk_distribution[risk_cat] = risk_distribution.get(risk_cat, 0) + 1
    
    print(f"\nRisk Distribution:")
    for risk, count in risk_distribution.items():
        print(f"{risk.title()}: {count} ({count/len(dataset)*100:.1f}%)")
