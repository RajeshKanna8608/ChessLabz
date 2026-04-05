import { useState } from 'react';
import PlayPage from './pages/Playpage';
import AnalyzePage from './pages/Analyzepage';
import './App.css';

function App() {
  const [page, setPage] = useState('play');
  const [gameToAnalyze, setGameToAnalyze] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const handleAnalyzeGame = (pgn, moves) => {
    setGameToAnalyze({ pgn, moves });
    setPage('analyze');
  };

  return (
    <div className="app">
      {/* Top Nav */}
      <nav className="navbar">
        <div className="nav-brand">
          <div className="nav-logo">♟</div>
          <span className="nav-title">ChessLab</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="nav-tabs">
            <button
              className={`nav-tab ${page === 'play' ? 'active' : ''}`}
              onClick={() => setPage('play')}
            >
              <span className="tab-icon">⚔️</span>
              Play
            </button>
            <button
              className={`nav-tab ${page === 'analyze' ? 'active' : ''}`}
              onClick={() => setPage('analyze')}
            >
              <span className="tab-icon">📊</span>
              Analyze
            </button>
          </div>
          {page === 'play' && (
            <button className="settings-btn" onClick={() => setShowSettings(true)}>⚙️</button>
          )}
        </div>
      </nav>

      {/* Pages */}
      <main className="main-content">
        {page === 'play' && (
          <PlayPage
            onAnalyzeGame={handleAnalyzeGame}
            showSettings={showSettings}
            setShowSettings={setShowSettings}
          />
        )}
        {page === 'analyze' && (
          <AnalyzePage gameData={gameToAnalyze} />
        )}
      </main>
    </div>
  );
}

export default App;