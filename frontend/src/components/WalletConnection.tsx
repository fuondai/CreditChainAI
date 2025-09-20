import React from 'react';

interface WalletConnectionProps {
  onConnect: () => void;
  isMetaMaskInstalled: boolean;
  loading: boolean;
}

const WalletConnection: React.FC<WalletConnectionProps> = ({
  onConnect,
  isMetaMaskInstalled,
  loading
}) => {
  return (
    <div className="glass rounded-2xl p-8 md:p-10 text-center">
      <div className="mb-8">
        <div className="w-16 h-16 md:w-18 md:h-18 bg-gradient-to-br from-primary-500 to-secondary-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
          <svg className="w-8 h-8 md:w-9 md:h-9 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <h2 className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-2">Connect Your Wallet</h2>
        <p className="text-gray-200 text-base md:text-lg">
          Connect your MetaMask wallet to start using CreditChain AI
        </p>
      </div>

      {!isMetaMaskInstalled ? (
        <div className="space-y-4">
          <div className="bg-yellow-500 bg-opacity-20 border border-yellow-500 rounded-lg p-4">
            <p className="text-yellow-200 font-semibold">MetaMask Not Detected</p>
            <p className="text-yellow-100 text-sm mt-1">
              Please install MetaMask to continue
            </p>
          </div>
          <a
            href="https://metamask.io/download/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-6 py-3 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg transition-colors"
          >
            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
            </svg>
            Install MetaMask
          </a>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-left">
            <div className="rounded-xl p-5 bg-gray-800/60 border border-white/10 hover:bg-gray-800/80 transition-colors shadow-sm">
              <div className="w-7 h-7 bg-green-500 rounded-full flex items-center justify-center mb-3 shadow">
                <span className="text-white font-bold text-xs">1</span>
              </div>
              <h3 className="text-white font-medium mb-1">Secure</h3>
              <p className="text-gray-300 text-sm leading-relaxed">
                Your data stays in your control with blockchain consent management
              </p>
            </div>
            
            <div className="rounded-xl p-5 bg-gray-800/60 border border-white/10 hover:bg-gray-800/80 transition-colors shadow-sm">
              <div className="w-7 h-7 bg-blue-500 rounded-full flex items-center justify-center mb-3 shadow">
                <span className="text-white font-bold text-xs">2</span>
              </div>
              <h3 className="text-white font-medium mb-1">Transparent</h3>
              <p className="text-gray-300 text-sm leading-relaxed">
                Explainable AI shows exactly how your credit score is calculated
              </p>
            </div>
            
            <div className="rounded-xl p-5 bg-gray-800/60 border border-white/10 hover:bg-gray-800/80 transition-colors shadow-sm">
              <div className="w-7 h-7 bg-purple-500 rounded-full flex items-center justify-center mb-3 shadow">
                <span className="text-white font-bold text-xs">3</span>
              </div>
              <h3 className="text-white font-medium mb-1">Fast</h3>
              <p className="text-gray-300 text-sm leading-relaxed">
                Get your credit score in seconds using alternative data sources
              </p>
            </div>
          </div>

          <button
            onClick={onConnect}
            disabled={loading}
            className="inline-flex items-center px-8 py-4 bg-gradient-to-r from-primary-600 to-secondary-600 hover:from-primary-500 hover:to-secondary-500 text-white font-semibold rounded-xl transition-transform transform hover:scale-[1.02] shadow-lg focus:outline-none focus:ring-2 focus:ring-primary-400/60 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {loading ? (
              <>
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Connecting...
              </>
            ) : (
              <>
                <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 8a6 6 0 01-7.743 5.743L10 14l-1 1-1 1H6v2H2v-4l4.257-4.257A6 6 0 1118 8zm-6-4a1 1 0 100 2 2 2 0 012 2 1 1 0 102 0 4 4 0 00-4-4z" clipRule="evenodd" />
                </svg>
                Connect MetaMask
              </>
            )}
          </button>

          {/* Helper notice removed per user request */}
        </div>
      )}
    </div>
  );
};

export default WalletConnection;
