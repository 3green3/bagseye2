import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Clock, Search, Plus } from 'lucide-react';

const BagsEye = () => {
  const [activeTab, setActiveTab] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [coins, setCoins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [manualCA, setManualCA] = useState('');

  useEffect(() => {
    fetchBagsTokens();
    const interval = setInterval(fetchBagsTokens, 60000); // Update every 60s to avoid rate limits
    return () => clearInterval(interval);
  }, []);

  const fetchBagsTokens = async () => {
    try {
      setLoading(true);
      setError(null);

      // Broad search to maximize chances of finding ...BAGS tokens
      const queries = ['sol', 'pump', 'bags', 'meme']; // multiple to get more results
      let allPairs = [];

      for (const q of queries) {
        const response = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${q}`);
        if (!response.ok) continue;
        const data = await response.json();
        allPairs = [...allPairs, ...(data.pairs || [])];
      }

      // Deduplicate by pairAddress
      const seen = new Set();
      const uniquePairs = allPairs.filter(pair => {
        if (seen.has(pair.pairAddress)) return false;
        seen.add(pair.pairAddress);
        return true;
      });

      const formattedCoins = uniquePairs
        .filter(pair =>
          pair.chainId === 'solana' &&
          pair.baseToken?.address?.toUpperCase().endsWith('BAGS')
        )
        .map(pair => {
          const priceUsd = parseFloat(pair.priceUsd || 0);
          const decimals = priceUsd < 0.00001 ? 10 : priceUsd < 0.001 ? 8 : 6;

          return {
            id: pair.pairAddress,
            name: pair.baseToken?.name || 'Unknown',
            symbol: pair.baseToken?.symbol || 'N/A',
            price: `$${priceUsd.toFixed(decimals)}`,
            priceNum: priceUsd,
            change24h: parseFloat(pair.priceChange?.h24 || 0),
            marketCap: (parseInt(pair.fdv || pair.marketCap || 0) || 0).toLocaleString(),
            marketCapNum: parseInt(pair.fdv || pair.marketCap || 0) || 0,
            volume: (parseInt(pair.volume?.h24 || 0) || 0).toLocaleString(),
            volumeNum: parseInt(pair.volume?.h24 || 0) || 0,
            createdAt: pair.pairCreatedAt || Date.now(),
            liquidity: parseInt(pair.liquidity?.usd || 0) || 0,
            txns24h: (pair.txns?.h24?.buys || 0) + (pair.txns?.h24?.sells || 0),
            feesEarned: Math.round((pair.volume?.h24 || 0) * 0.003) / 100, // ~0.3% fee estimate for top earners
            imageUrl: pair.info?.imageUrl,
            dexUrl: pair.url,
            contractAddress: pair.baseToken?.address || '',
          };
        })
        .slice(0, 80); // Reasonable limit

      setCoins(formattedCoins);
      setLastUpdate(new Date());
      setLoading(false);
    } catch (err) {
      console.error('Error fetching tokens:', err);
      setError(err.message || 'Failed to fetch data from DexScreener');
      setLoading(false);
    }
  };

  const addManualToken = async () => {
    if (!manualCA.trim() || !manualCA.toUpperCase().endsWith('BAGS')) {
      setError('Please enter a valid Solana address ending with BAGS');
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(`https://api.dexscreener.com/latest/dex/pairs/solana/${manualCA.trim()}`);
      if (!response.ok) throw new Error('Pair not found');
      const data = await response.json();

      if (!data.pairs?.length) throw new Error('No pair found for this address');

      const pair = data.pairs[0];
      const priceUsd = parseFloat(pair.priceUsd || 0);
      const decimals = priceUsd < 0.00001 ? 10 : priceUsd < 0.001 ? 8 : 6;

      const newCoin = {
        id: pair.pairAddress,
        name: pair.baseToken?.name || 'Unknown',
        symbol: pair.baseToken?.symbol || 'N/A',
        price: `$${priceUsd.toFixed(decimals)}`,
        priceNum: priceUsd,
        change24h: parseFloat(pair.priceChange?.h24 || 0),
        marketCap: (parseInt(pair.fdv || pair.marketCap || 0) || 0).toLocaleString(),
        marketCapNum: parseInt(pair.fdv || pair.marketCap || 0) || 0,
        volume: (parseInt(pair.volume?.h24 || 0) || 0).toLocaleString(),
        volumeNum: parseInt(pair.volume?.h24 || 0) || 0,
        createdAt: pair.pairCreatedAt || Date.now(),
        liquidity: parseInt(pair.liquidity?.usd || 0) || 0,
        txns24h: (pair.txns?.h24?.buys || 0) + (pair.txns?.h24?.sells || 0),
        feesEarned: Math.round((pair.volume?.h24 || 0) * 0.003) / 100,
        imageUrl: pair.info?.imageUrl,
        dexUrl: pair.url,
        contractAddress: pair.baseToken?.address || '',
      };

      setCoins(prev => {
        const exists = prev.some(c => c.id === newCoin.id);
        return exists ? prev : [newCoin, ...prev];
      });
      setManualCA('');
      setLastUpdate(new Date());
      setLoading(false);
    } catch (err) {
      setError(err.message || 'Failed to add token');
      setLoading(false);
    }
  };

  const filteredCoins = coins
    .filter(coin => {
      const matchesSearch =
        coin.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        coin.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
        coin.contractAddress.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;

      switch (activeTab) {
        case 'topEarners':
          return true;
        case 'top':
          return coin.change24h > 0;
        case 'worst':
          return coin.change24h < 0;
        case 'new':
          const hoursSince = (Date.now() - coin.createdAt) / (3600 * 1000);
          return hoursSince < 24;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      switch (activeTab) {
        case 'topEarners':
          return b.feesEarned - a.feesEarned;
        case 'top':
          return b.change24h - a.change24h;
        case 'worst':
          return a.change24h - b.change24h;
        case 'new':
          return b.createdAt - a.createdAt;
        default:
          return b.marketCapNum - a.marketCapNum; // fallback sort by mcap
      }
    })
    .slice(0, activeTab === 'topEarners' ? 50 : 100);

  const getTimeAgo = (timestamp) => {
    const diffMs = Date.now() - timestamp;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-black to-blue-900 text-white">
      <header className="border-b border-purple-500/20 bg-black/40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">
              BagsEye
            </h1>
            <div className="flex items-center gap-4">
              <button
                onClick={fetchBagsTokens}
                disabled={loading}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 rounded-lg font-medium transition-all flex items-center gap-2"
              >
                {loading ? '↻' : '🔄'} Refresh
              </button>
              {lastUpdate && (
                <div className="text-sm text-purple-300">
                  Updated: {lastUpdate.toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search by name, symbol or address..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-black/40 border border-purple-500/30 rounded-lg placeholder-purple-400/50 focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Add Token Input (like bagscreener) */}
          <div className="flex gap-2 items-center">
            <input
              type="text"
              placeholder="Add token by CA (must end with BAGS)"
              value={manualCA}
              onChange={(e) => setManualCA(e.target.value)}
              className="flex-1 pl-4 py-3 bg-black/40 border border-purple-500/30 rounded-lg placeholder-purple-400/50 focus:outline-none focus:border-purple-500"
            />
            <button
              onClick={addManualToken}
              disabled={loading || !manualCA.trim()}
              className="px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-green-800 rounded-lg font-medium transition-all flex items-center gap-2"
            >
              <Plus className="w-5 h-5" /> Add
            </button>
          </div>

          <div className="flex gap-2 flex-wrap">
            {['all', 'topEarners', 'top', 'worst', 'new'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2 ${
                  activeTab === tab
                    ? tab === 'topEarners' ? 'bg-yellow-600 shadow-yellow-500/50 text-white'
                      : tab === 'top' ? 'bg-green-600 shadow-green-500/50 text-white'
                      : tab === 'worst' ? 'bg-red-600 shadow-red-500/50 text-white'
                      : tab === 'new' ? 'bg-blue-600 shadow-blue-500/50 text-white'
                      : 'bg-purple-600 text-white'
                    : 'bg-black/40 text-purple-300 border border-purple-500/30 hover:border-purple-500'
                }`}
              >
                {tab === 'all' && 'All Bags'}
                {tab === 'topEarners' && <>💰 Top Earners</>}
                {tab === 'top' && <><TrendingUp className="w-4 h-4" /> Top</>}
                {tab === 'worst' && <><TrendingDown className="w-4 h-4" /> Worst</>}
                {tab === 'new' && <><Clock className="w-4 h-4" /> New</>}
              </button>
            ))}
          </div>
        </div>

        {loading && coins.length === 0 ? (
          <div className="bg-black/40 border border-purple-500/30 rounded-lg p-12 text-center">
            <div className="animate-spin w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <div className="text-purple-300">Loading Bags.fm tokens...</div>
          </div>
        ) : error ? (
          <div className="bg-black/40 border border-red-500/30 rounded-lg p-12 text-center">
            <div className="text-red-400 text-lg mb-4">⚠️ {error}</div>
            <button
              onClick={fetchBagsTokens}
              className="px-6 py-2 bg-red-600 hover:bg-red-700 rounded-lg font-medium"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="bg-black/40 border border-purple-500/30 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-max">
                <thead>
                  <tr className="border-b border-purple-500/30 bg-black/60">
                    <th className="px-4 py-4 text-left text-purple-300 font-semibold">#</th>
                    <th className="px-4 py-4 text-left text-purple-300 font-semibold">Token</th>
                    <th className="px-4 py-4 text-right text-purple-300 font-semibold">Price</th>
                    <th className="px-4 py-4 text-right text-purple-300 font-semibold">24h Change</th>
                    {activeTab === 'topEarners' && (
                      <th className="px-4 py-4 text-right text-purple-300 font-semibold">Est. Fees</th>
                    )}
                    <th className="px-4 py-4 text-right text-purple-300 font-semibold">Market Cap</th>
                    <th className="px-4 py-4 text-right text-purple-300 font-semibold">Volume 24h</th>
                    {activeTab === 'new' && (
                      <th className="px-4 py-4 text-right text-purple-300 font-semibold">Age</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredCoins.map((coin, index) => (
                    <tr
                      key={coin.id}
                      className="border-b border-purple-500/10 hover:bg-purple-500/10 transition-colors cursor-pointer"
                      onClick={() => coin.dexUrl && window.open(coin.dexUrl, '_blank')}
                    >
                      <td className="px-4 py-4 text-purple-400">{index + 1}</td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          {coin.imageUrl ? (
                            <img
                              src={coin.imageUrl}
                              alt={coin.symbol}
                              className="w-8 h-8 rounded-full object-cover"
                              onError={e => { e.target.style.display = 'none'; }}
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold">
                              {coin.symbol.slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-medium">{coin.name}</div>
                            <div className="text-sm text-purple-400 flex items-center gap-2">
                              {coin.symbol}
                              <span className="text-xs text-purple-600">...{coin.contractAddress.slice(-6)}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right font-medium">{coin.price}</td>
                      <td className="px-4 py-4 text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-sm font-medium ${
                            coin.change24h >= 0
                              ? 'text-green-400 bg-green-900/30'
                              : 'text-red-400 bg-red-900/30'
                          }`}
                        >
                          {coin.change24h >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {coin.change24h.toFixed(2)}%
                        </span>
                      </td>
                      {activeTab === 'topEarners' && (
                        <td className="px-4 py-4 text-right text-yellow-400 font-bold">
                          ${coin.feesEarned.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                      )}
                      <td className="px-4 py-4 text-right text-purple-300">{coin.marketCap}</td>
                      <td className="px-4 py-4 text-right text-purple-300">{coin.volume}</td>
                      {activeTab === 'new' && (
                        <td className="px-4 py-4 text-right text-blue-400 font-medium">
                          {getTimeAgo(coin.createdAt)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredCoins.length > 0 ? (
              <div className="p-4 border-t border-purple-500/30 text-center text-sm text-purple-400">
                Showing {filteredCoins.length} Bags.fm-style tokens (CA ends with BAGS) • Data via DexScreener
              </div>
            ) : (
              <div className="p-12 text-center text-purple-400">
                No tokens found. Try adding one manually or wait for new launches.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default BagsEye;