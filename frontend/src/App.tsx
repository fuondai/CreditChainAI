import React, { useState, useEffect, useRef } from 'react';
import { ethers } from 'ethers';
import WalletConnection from './components/WalletConnection';
import ConsentManager from './components/ConsentManager';
import DataUpload from './components/DataUpload';
import CreditScoreDisplay from './components/CreditScoreDisplay';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorMessage from './components/ErrorMessage';

// Types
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

function App() {
  // State management
  const [wallet, setWallet] = useState<WalletState>({
    address: null,
    provider: null,
    signer: null,
    connected: false
  });

  const [consent, setConsent] = useState<ConsentState>({
    granted: false,
    dataTypes: [],
    expiryTime: null,
    transactionHash: null
  });

  const [creditScore, setCreditScore] = useState<CreditScoreResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(1);

  // Check if MetaMask is installed
  const isMetaMaskInstalled = () => {
    return (
      typeof window !== 'undefined' &&
      typeof window.ethereum !== 'undefined' &&
      !!(window.ethereum && (window.ethereum.isMetaMask || true))
    );
  };

  // Connect wallet
  const connectWallet = async () => {
    if (!isMetaMaskInstalled()) {
      setError('MetaMask is not installed. Please install MetaMask to continue.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (!window.ethereum) {
        throw new Error('MetaMask not found');
      }
      const provider = new ethers.providers.Web3Provider(window.ethereum as any);
      await provider.send('eth_requestAccounts', []);
      
      const signer = provider.getSigner();
      const address = await signer.getAddress();

      // Require a signature to confirm explicit user intent (forces MetaMask prompt)
      try {
        const timestamp = new Date().toISOString();
        await signer.signMessage(`Sign to connect to CreditChain AI\nTime: ${timestamp}`);
      } catch (signErr: any) {
        // Treat any signature error as a hard failure to prevent false-connected state
        if (signErr?.code === 4001) {
          throw new Error('Signature rejected in MetaMask');
        }
        throw new Error(signErr?.message || 'Signature failed in MetaMask');
      }

      // Only mark as connected AFTER successful signature step
      setWallet({
        address,
        provider,
        signer,
        connected: true
      });

      setCurrentStep(2);
      console.log('Wallet connected:', address);

    } catch (error: any) {
      console.error('Wallet connection error:', error);
      // Ensure we hard reset any partial state if something failed mid-way
      disconnectWallet();
      setError(error.message || 'Failed to connect wallet');
    } finally {
      setLoading(false);
    }
  };

  // Disconnect wallet
  const disconnectWallet = () => {
    setWallet({
      address: null,
      provider: null,
      signer: null,
      connected: false
    });
    setConsent({
      granted: false,
      dataTypes: [],
      expiryTime: null,
      transactionHash: null
    });
    setCreditScore(null);
    setCurrentStep(1);
  };

  // Handle consent granted
  const handleConsentGranted = (consentData: {
    dataTypes: string[];
    expiryTime: number;
    transactionHash: string;
  }) => {
    setConsent({
      granted: true,
      dataTypes: consentData.dataTypes,
      expiryTime: consentData.expiryTime,
      transactionHash: consentData.transactionHash
    });
    setCurrentStep(3);
  };

  // Handle consent revoked
  const handleConsentRevoked = () => {
    setConsent({
      granted: false,
      dataTypes: [],
      expiryTime: null,
      transactionHash: null
    });
    setCreditScore(null);
    setCurrentStep(2);
  };

  // Handle credit score generated
  const handleScoreGenerated = (scoreData: CreditScoreResult) => {
    setCreditScore(scoreData);
    setCurrentStep(4);
  };

  // Handle errors
  const handleError = (errorMessage: string) => {
    setError(errorMessage);
  };

  // Clear error
  const clearError = () => {
    setError(null);
  };

  // Listen for account and chain changes (without recursive reconnects)
  useEffect(() => {
    if (!isMetaMaskInstalled() || !window.ethereum) return;

    const handleAccountsChanged = async (accounts: string[]) => {
      if (accounts.length === 0) {
        disconnectWallet();
      } else {
        try {
          const provider = new ethers.providers.Web3Provider(window.ethereum as any);
          const signer = provider.getSigner();
          const address = accounts[0];

          // Confirm intent with signature; if rejected, disconnect and show error
          try {
            const timestamp = new Date().toISOString();
            await signer.signMessage(`Sign to connect to CreditChain AI\nTime: ${timestamp}`);
          } catch (signErr: any) {
            disconnectWallet();
            const msg = signErr?.code === 4001
              ? 'Signature rejected in MetaMask. Wallet not connected.'
              : 'Signature failed in MetaMask. Wallet not connected.';
            setError(msg);
            return;
          }

          setWallet({ address, provider, signer, connected: true });
        } catch (e) {
          console.error('Error updating account after change:', e);
        }
      }
    };

    const handleChainChanged = () => {
      // Safer to refresh state instead of full reload to avoid losing context
      setCreditScore(null);
      setConsent({ granted: false, dataTypes: [], expiryTime: null, transactionHash: null });
      setCurrentStep(1);
    };

    (window.ethereum as any).on('accountsChanged', handleAccountsChanged);
    (window.ethereum as any).on('chainChanged', handleChainChanged);

    return () => {
      if (window.ethereum?.removeListener) {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum.removeListener('chainChanged', handleChainChanged);
      }
    };
  }, [wallet.connected]);

  // Progress indicator
  const ProgressIndicator = () => (
    <div className="flex items-center justify-center mb-8">
      <div className="flex items-center space-x-4">
        {[1, 2, 3, 4].map((step) => (
          <React.Fragment key={step}>
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shadow ${
                currentStep >= step
                  ? 'bg-primary-600 text-white ring-2 ring-primary-400/50'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {step}
            </div>
            {step < 4 && (
              <div
                className={`w-12 h-[2px] ${
                  currentStep > step ? 'bg-primary-600' : 'bg-slate-700'
                }`}
              />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );

  const StepLabels = () => null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-900">
      {/* Header */}
      <header className="bg-black/40 backdrop-blur-md shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <img
                src={`${process.env.PUBLIC_URL}/logo.svg?v=1`}
                alt="CreditChain AI Logo"
                className="w-16 h-16 md:w-18 md:h-18 rounded-xl shadow-md object-contain bg-transparent"
                onError={(e) => {
                  // Fallback to favicon if custom logo fails to load
                  (e.currentTarget as HTMLImageElement).src = `${process.env.PUBLIC_URL}/favicon.ico`;
                }}
              />
              <div>
                <h1 className="text-2xl font-semibold text-white tracking-tight">CreditChain AI</h1>
                <p className="text-sm text-gray-200">Credit, Unchained</p>
              </div>
            </div>
            
            {wallet.connected && (
              <div className="flex items-center space-x-4">
                <div className="text-right">
                  <p className="text-xs uppercase tracking-wide text-gray-300">Connected</p>
                  <p className="text-sm font-mono text-white/90">
                    {wallet.address?.slice(0, 6)}...{wallet.address?.slice(-4)}
                  </p>
                </div>
                <button
                  onClick={disconnectWallet}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors shadow focus:outline-none focus:ring-2 focus:ring-red-400/60"
                >
                  Disconnect
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Progress Indicator */}
        <div className="mb-8">
          <ProgressIndicator />
          <StepLabels />
        </div>

        {/* Error Display */}
        {error && (
          <ErrorMessage 
            message={error} 
            onClose={clearError}
          />
        )}

        {/* Loading Spinner */}
        {loading && <LoadingSpinner />}

        {/* Step Content */}
        <div className="space-y-8">
          {/* Step 1: Wallet Connection */}
          {!wallet.connected && (
            <WalletConnection
              onConnect={connectWallet}
              isMetaMaskInstalled={isMetaMaskInstalled()}
              loading={loading}
            />
          )}

          {/* Step 2: Consent Management */}
          {wallet.connected && !consent.granted && (
            <ConsentManager
              wallet={wallet}
              onConsentGranted={handleConsentGranted}
              onError={handleError}
            />
          )}

          {/* Step 3: Data Upload */}
          {wallet.connected && consent.granted && !creditScore && (
            <DataUpload
              wallet={wallet}
              consent={consent}
              onScoreGenerated={handleScoreGenerated}
              onError={handleError}
            />
          )}

          {/* Step 4: Credit Score Display */}
          {creditScore && (
            <CreditScoreDisplay
              scoreData={creditScore}
              wallet={wallet}
              consent={consent}
              onReset={() => {
                setCreditScore(null);
                setCurrentStep(3);
              }}
              onRevokeConsent={handleConsentRevoked}
            />
          )}
        </div>

        {/* Footer */}
        <div className="mt-16"></div>
      </main>
    </div>
  );
}

export default App;
