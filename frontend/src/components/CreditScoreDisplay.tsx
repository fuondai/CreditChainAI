import React, { useState } from 'react';
import { ethers } from 'ethers';

interface WalletState {
  address: string | null;
  provider: ethers.providers.Web3Provider | null;
  signer: ethers.Signer | null;
  connected: boolean;
}

interface ConsentState {
  granted: boolean;
  dataTypes: string[];
  expiryTime: number | null;
  transactionHash: string | null;
}

interface CreditScoreResult {
  creditScore: number;
  confidence: number;
  riskCategory: string;
  topFeatures: Array<{
    feature: string;
    value: number;
    importance: number;
  }>;
  explanation?: any;
  processingTimeMs: number;
}

interface CreditScoreDisplayProps {
  scoreData: CreditScoreResult;
  wallet: WalletState;
  consent: ConsentState;
  onReset: () => void;
  onRevokeConsent: () => void;
}

const CreditScoreDisplay: React.FC<CreditScoreDisplayProps> = ({
  scoreData,
  wallet,
  consent,
  onReset,
  onRevokeConsent
}) => {
  const [showDetails, setShowDetails] = useState(false);

  const getScoreColor = (score: number) => {
    if (score >= 750) return 'text-green-400';
    if (score >= 650) return 'text-yellow-400';
    return 'text-red-400';
  };

  const getScoreGradient = (score: number) => {
    if (score >= 750) return 'from-green-500 to-green-600';
    if (score >= 650) return 'from-yellow-500 to-yellow-600';
    return 'from-red-500 to-red-600';
  };

  const getScoreGradientColors = (score: number): { start: string; end: string } => {
    if (score >= 750) return { start: '#22c55e', end: '#16a34a' }; // green-500 -> green-600
    if (score >= 650) return { start: '#facc15', end: '#eab308' }; // yellow-400/500 -> stronger
    return { start: '#ef4444', end: '#dc2626' }; // red-500 -> red-600
  };

  const getRiskBadgeColor = (risk: string) => {
    switch (risk.toLowerCase()) {
      case 'low': return 'bg-green-500 text-green-100';
      case 'medium': return 'bg-yellow-500 text-yellow-100';
      case 'high': return 'bg-red-500 text-red-100';
      default: return 'bg-gray-500 text-gray-100';
    }
  };

  const formatFeatureName = (feature: string) => {
    return feature
      .replace(/_/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase());
  };

  const formatFeatureValue = (feature: string, value: number) => {
    if (feature.includes('ratio') || feature.includes('sentiment')) {
      return value.toFixed(2);
    }
    if (feature.includes('income') || feature.includes('expense') || feature.includes('amount')) {
      return (value / 1000000).toFixed(1) + 'M VND';
    }
    return value.toFixed(0);
  };

  const downloadReport = () => {
    const report = {
      timestamp: new Date().toISOString(),
      userAddress: wallet.address,
      creditScore: scoreData.creditScore,
      confidence: scoreData.confidence,
      riskCategory: scoreData.riskCategory,
      topFeatures: scoreData.topFeatures,
      processingTime: scoreData.processingTimeMs,
      consentDetails: {
        dataTypes: consent.dataTypes,
        expiryTime: consent.expiryTime,
        transactionHash: consent.transactionHash
      }
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credit-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Main Score Display */}
      <div className="glass rounded-2xl p-8 md:p-10 text-center">
        <div className="mb-6">
          <h2 className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-2">Your Credit Score</h2>
          <p className="text-gray-200">
            Generated using AI analysis of your consented data
          </p>
        </div>

        {/* Score Circle */}
        <div className="relative w-48 h-48 mx-auto mb-6">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            {/* Background circle */}
            <circle
              cx="50"
              cy="50"
              r="40"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="8"
              fill="none"
            />
            {/* Progress circle */}
            <circle
              cx="50"
              cy="50"
              r="40"
              stroke="url(#scoreGradient)"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${(scoreData.creditScore / 850) * 251.2} 251.2`}
              className="transition-all duration-1000 ease-out"
            />
            <defs>
              <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={getScoreGradientColors(scoreData.creditScore).start} />
                <stop offset="100%" stopColor={getScoreGradientColors(scoreData.creditScore).end} />
              </linearGradient>
            </defs>
          </svg>
          
          {/* Score text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className={`text-5xl md:text-6xl font-bold ${getScoreColor(scoreData.creditScore)}`}>
              {Math.round(scoreData.creditScore)}
            </div>
            <div className="text-gray-300 text-sm">out of 850</div>
          </div>
        </div>

        {/* Risk Category and Confidence */}
        <div className="flex items-center justify-center space-x-4 mb-6">
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${getRiskBadgeColor(scoreData.riskCategory)}`}>
            {scoreData.riskCategory.toUpperCase()} RISK
          </span>
          <span className="text-gray-200">
            {(scoreData.confidence * 100).toFixed(1)}% Confidence
          </span>
        </div>

        {/* Processing Time */}
        <div className="text-sm text-gray-300">
          Generated in {scoreData.processingTimeMs}ms
        </div>
      </div>

      {/* Top Features */}
      <div className="glass rounded-2xl p-8 md:p-10">
        <h3 className="text-2xl font-semibold text-white tracking-tight mb-6">Key Factors</h3>
        <div className="space-y-4">
          {scoreData.topFeatures.slice(0, 5).map((feature, index) => (
            <div key={index} className="flex items-center justify-between p-5 rounded-xl bg-gray-800/70 border border-white/10">
              <div className="flex-1">
                <div className="text-white font-medium">
                  {formatFeatureName(feature.feature)}
                </div>
                <div className="text-gray-300 text-sm">
                  Value: <span className="text-gray-100 font-semibold">{formatFeatureValue(feature.feature, feature.value)}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-red-400 text-lg font-bold drop-shadow-sm">
                  {(feature.importance * 100).toFixed(1)}%
                </div>
                <div className="text-gray-300 text-xs uppercase tracking-wide">Impact</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Analysis */}
      <div className="glass rounded-2xl p-8 md:p-10">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-2xl font-semibold text-white tracking-tight">Detailed Analysis</h3>
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-colors shadow focus:outline-none focus:ring-2 focus:ring-primary-400/60"
          >
            {showDetails ? 'Hide Details' : 'Show Details'}
          </button>
        </div>

        {showDetails && (
          <div className="space-y-6">
            {/* Score Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl p-4 bg-gray-800/60 border border-white/10">
                <div className="text-gray-300 text-sm">Payment History</div>
                <div className="text-white text-2xl font-bold">
                  {scoreData.creditScore >= 700 ? 'Excellent' : scoreData.creditScore >= 600 ? 'Good' : 'Fair'}
                </div>
              </div>
              <div className="rounded-xl p-4 bg-gray-800/60 border border-white/10">
                <div className="text-gray-300 text-sm">Financial Behavior</div>
                <div className="text-white text-2xl font-bold">
                  {scoreData.confidence > 0.8 ? 'Stable' : scoreData.confidence > 0.6 ? 'Moderate' : 'Variable'}
                </div>
              </div>
              <div className="rounded-xl p-4 bg-gray-800/60 border border-white/10">
                <div className="text-gray-300 text-sm">Data Quality</div>
                <div className="text-white text-2xl font-bold">
                  {consent.dataTypes.length >= 3 ? 'High' : consent.dataTypes.length >= 2 ? 'Medium' : 'Low'}
                </div>
              </div>
            </div>

            {/* Recommendations */}
            <div className="bg-blue-500/20 border border-blue-500/40 rounded-xl p-4">
              <h4 className="text-blue-200 font-semibold mb-2">Recommendations</h4>
              <ul className="text-blue-100 text-sm space-y-1">
                {scoreData.creditScore < 650 && (
                  <>
                    <li>• Maintain consistent income and reduce expense volatility</li>
                    <li>• Improve social media sentiment around financial topics</li>
                  </>
                )}
                {scoreData.creditScore >= 650 && scoreData.creditScore < 750 && (
                  <>
                    <li>• Continue building positive financial habits</li>
                    <li>• Consider diversifying payment methods</li>
                  </>
                )}
                {scoreData.creditScore >= 750 && (
                  <>
                    <li>• Excellent credit profile! Maintain current habits</li>
                    <li>• You may qualify for premium financial products</li>
                  </>
                )}
                <li>• Regular monitoring can help track improvements</li>
              </ul>
            </div>

            {/* Technical Details */}
            <div className="bg-gray-500/20 border border-gray-500/40 rounded-xl p-4">
              <h4 className="text-gray-200 font-semibold mb-2">Technical Details</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-400">Model:</span>
                  <span className="text-gray-200 ml-2">Ensemble (XGBoost + LightGBM)</span>
                </div>
                <div>
                  <span className="text-gray-400">Features:</span>
                  <span className="text-gray-200 ml-2">{scoreData.topFeatures.length} analyzed</span>
                </div>
                <div>
                  <span className="text-gray-400">Data Sources:</span>
                  <span className="text-gray-200 ml-2">{consent.dataTypes.length} types</span>
                </div>
                <div>
                  <span className="text-gray-400">Processing:</span>
                  <span className="text-gray-200 ml-2">{scoreData.processingTimeMs}ms</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="glass rounded-2xl p-8 md:p-10">
        <h3 className="text-2xl font-semibold text-white tracking-tight mb-6">Next Steps</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={downloadReport}
            className="flex flex-col items-center p-4 bg-green-600 hover:bg-green-500 text-white rounded-xl transition-colors shadow focus:outline-none focus:ring-2 focus:ring-green-300/60"
          >
            <svg className="w-6 h-6 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-sm font-semibold">Download Report</span>
          </button>

          <button
            onClick={onReset}
            className="flex flex-col items-center p-4 bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-colors shadow focus:outline-none focus:ring-2 focus:ring-primary-400/60"
          >
            <svg className="w-6 h-6 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span className="text-sm font-semibold">Generate New</span>
          </button>

          <button
            onClick={() => window.open('https://hdbank.com.vn', '_blank')}
            className="flex flex-col items-center p-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors shadow focus:outline-none focus:ring-2 focus:ring-blue-300/60"
          >
            <svg className="w-6 h-6 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <span className="text-sm font-semibold">Apply for Loan</span>
          </button>

          <button
            onClick={onRevokeConsent}
            className="flex flex-col items-center p-4 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors shadow focus:outline-none focus:ring-2 focus:ring-red-300/60"
          >
            <svg className="w-6 h-6 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L18.364 5.636M5.636 18.364l12.728-12.728" />
            </svg>
            <span className="text-sm font-semibold">Revoke Consent</span>
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="text-center text-sm text-gray-300">
        <p>This credit score is for demonstration purposes only</p>
        <p>Wallet: {wallet.address?.slice(0, 6)}...{wallet.address?.slice(-4)} | 
           Consent TX: {consent.transactionHash !== 'existing' ? 
             `${consent.transactionHash?.slice(0, 6)}...${consent.transactionHash?.slice(-4)}` : 
             'Existing'}</p>
      </div>
    </div>
  );
};

export default CreditScoreDisplay;
