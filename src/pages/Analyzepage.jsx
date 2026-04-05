import { useState, useEffect, useCallback, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { useStockfish } from '../hooks/usestockfish';
import { getMoveLabel } from '../utils/chessUtils';
import './AnalyzePage.css';

const getWinProb = (evalPawns) => {
  const cp = evalPawns * 100;
  return 1 / (1 + Math.exp(-0.0035 * cp));
};

const classifyMove = (evalBefore, evalAfter, isWhite) => {
  if (evalBefore === null || evalAfter === null) return null;

  const beforeIsMate = Math.abs(evalBefore) === 999;
  const afterIsMate = Math.abs(evalAfter) === 999;

  if (!beforeIsMate && !afterIsMate) {
    const wpBefore = isWhite ? getWinProb(evalBefore) : getWinProb(-evalBefore);
    const wpAfter = isWhite ? getWinProb(evalAfter) : getWinProb(-evalAfter);
    const loss = Math.max(0, wpBefore - wpAfter);

    if (loss < 0.01) return 'best';
    if (loss < 0.045) return 'good';
    if (loss < 0.09) return 'inaccuracy';
    if (loss < 0.18) return 'mistake';
    return 'blunder';
  }

  const drop = isWhite ? (evalBefore - evalAfter) : (evalAfter - evalBefore);
  if (drop >= 3) return 'blunder';
  if (drop >= 1.5) return 'mistake';
  if (drop >= 0.5) return 'inaccuracy';
  if (drop >= -0.1) return 'good';
  return 'best';
};

export default function AnalyzePage({ gameData }) {
  const [positions, setPositions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnMode, setPgnMode] = useState(!gameData);
  const [evalHistory, setEvalHistory] = useState([]);
  const { ready, evaluatePosition } = useStockfish();
  const analyzeRef = useRef(false);

  const [playerNames, setPlayerNames] = useState({ white: 'White', black: 'Black' });

  const loadFromPgn = useCallback((pgn) => {
    try {
      const tempGame = new Chess();
      tempGame.loadPgn(pgn);

      // Parse player names from headers
      const whiteMatch = pgn.match(/\[White "(.+?)"\]/);
      const blackMatch = pgn.match(/\[Black "(.+?)"\]/);
      setPlayerNames({
        white: whiteMatch?.[1] || 'White',
        black: blackMatch?.[1] || 'Black',
      });

      const history = tempGame.history({ verbose: true });
      const positionList = [];

      const replayGame = new Chess();
      positionList.push({ fen: replayGame.fen(), move: null, san: 'Start', moveIndex: -1 });

      for (const move of history) {
        replayGame.move(move.san);
        positionList.push({
          fen: replayGame.fen(),
          move,
          san: move.san,
          moveIndex: positionList.length - 1,
          color: move.color,
        });
      }

      setPositions(positionList);
      setCurrentIndex(0);
      setEvalHistory([]);
      setPgnMode(false);
      return positionList;
    } catch (e) {
      alert('Invalid PGN. Please check and try again.');
      return null;
    }
  }, []);

  const runAnalysis = useCallback(async (positionList) => {
    if (!ready || analyzeRef.current) return;
    analyzeRef.current = true;
    setAnalyzing(true);

    const evals = new Array(positionList.length).fill(null);
    const bestMoves = new Array(positionList.length).fill(null);

    for (let i = 0; i < positionList.length; i++) {
      if (!analyzeRef.current) break;
      const result = await evaluatePosition(positionList[i].fen, 14);
      if (result) {
        evals[i] = result.eval;
        bestMoves[i] = result.bestMove;
      }
      setAnalysisProgress(Math.round(((i + 1) / positionList.length) * 100));
    }

    const classified = positionList.map((pos, i) => {
      if (i === 0) return { ...pos, eval: evals[i], classification: null };
      const isWhite = pos.color === 'w';
      const classification = classifyMove(evals[i - 1], evals[i], isWhite);
      return { ...pos, eval: evals[i], bestMove: bestMoves[i - 1], classification };
    });

    setPositions(classified);
    setEvalHistory(evals);
    setAnalyzing(false);
    analyzeRef.current = false;
  }, [ready, evaluatePosition]);

  useEffect(() => {
    if (gameData?.pgn) {
      setPgnInput(gameData.pgn);
      setPgnMode(false);
    }
  }, [gameData]);

  useEffect(() => {
    if (gameData?.pgn && !pgnMode) {
      const loaded = loadFromPgn(gameData.pgn);
      if (loaded) runAnalysis(loaded);
    }
  }, [gameData, loadFromPgn]);

  const handleAnalyze = () => {
    const loaded = loadFromPgn(pgnInput);
    if (loaded) setTimeout(() => runAnalysis(loaded), 300);
  };

  const currentPos = positions[currentIndex];
  const currentEval = currentPos?.eval ?? 0;
  const clampedEval = Math.max(-10, Math.min(10, currentEval ?? 0));
  const whitePercent = ((clampedEval + 10) / 20) * 100;

  const moveStats = positions.slice(1).reduce((acc, pos) => {
    if (pos && pos.classification && acc.hasOwnProperty(pos.classification)) {
      acc[pos.classification] += 1;
    }
    return acc;
  }, { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 });

  const whiteMoveStats = positions.slice(1).filter(p => p.color === 'w').reduce((acc, pos) => {
    if (pos && pos.classification && acc.hasOwnProperty(pos.classification)) {
      acc[pos.classification] += 1;
    }
    return acc;
  }, { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 });

  const blackMoveStats = positions.slice(1).filter(p => p.color === 'b').reduce((acc, pos) => {
    if (pos && pos.classification && acc.hasOwnProperty(pos.classification)) {
      acc[pos.classification] += 1;
    }
    return acc;
  }, { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 });

  const goTo = (index) => setCurrentIndex(Math.max(0, Math.min(positions.length - 1, index)));

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'ArrowLeft') goTo(currentIndex - 1);
      if (e.key === 'ArrowRight') goTo(currentIndex + 1);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [currentIndex, positions.length]);

  const classStats = [
    { key: 'best', label: 'Best', symbol: '!!', color: '#10B981' },
    { key: 'good', label: 'Good', symbol: '!', color: '#8B5CF6' },
    { key: 'inaccuracy', label: 'Inaccuracy', symbol: '?!', color: '#3B82F6' },
    { key: 'mistake', label: 'Mistake', symbol: '?', color: '#F59E0B' },
    { key: 'blunder', label: 'Blunder', symbol: '??', color: '#EF4444' },
  ];

  if (pgnMode || positions.length === 0) {
    return (
      <div className="analyze-page">
        <div className="pgn-input-area fade-in">
          <div className="card pgn-card">
            <div className="card-title" style={{ fontSize: 20, marginBottom: 6 }}>📋 Analyze a Game</div>
            <div className="card-subtitle" style={{ marginBottom: 20 }}>
              Paste a PGN from Chess.com, Lichess, or any source
            </div>
            <textarea
              className="pgn-textarea"
              placeholder={`Paste your PGN here...\n\n[Event "Casual Game"]\n[White "Player1"]\n[Black "Player2"]\n\n1. e4 e5 2. Nf3 ...`}
              value={pgnInput}
              onChange={e => setPgnInput(e.target.value)}
              rows={10}
            />
            <button
              className="btn btn-primary btn-full"
              style={{ marginTop: 16 }}
              onClick={handleAnalyze}
              disabled={!ready || !pgnInput.trim()}
            >
              {!ready ? '⏳ Loading Engine...' : '🔍 Analyze with Stockfish'}
            </button>
            {!ready && (
              <p style={{ textAlign: 'center', marginTop: 12, fontSize: 13, color: 'var(--text-secondary)' }}>
                Stockfish engine is loading, please wait...
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="analyze-page">
      {analyzing && (
        <div className="analyzing-banner fade-in">
          <div className="analyzing-content">
            <div className="analyzing-spinner"></div>
            <span>Analyzing with Stockfish... {analysisProgress}%</span>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${analysisProgress}%` }}></div>
            </div>
          </div>
        </div>
      )}

      <div className="analyze-layout">
        <div className="analyze-left">
          <div className="card eval-card">
            <div className="card-title">Position Evaluation</div>
            <div className="eval-display">
              <span className="eval-number" style={{ color: currentEval >= 0 ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {currentEval === 999 ? 'M' : currentEval === -999 ? '-M' : currentEval >= 0 ? `+${currentEval?.toFixed(2)}` : currentEval?.toFixed(2)}
              </span>
              <span className="eval-favor">
                {currentEval > 0.3 ? '⬜ White is better' : currentEval < -0.3 ? '⬛ Black is better' : '⚖️ Equal position'}
              </span>
            </div>
            <div className="eval-bar-container">
              <div className="eval-bar">
                <div className="eval-fill white" style={{ height: `${whitePercent}%` }}></div>
                <div className="eval-fill black" style={{ height: `${100 - whitePercent}%` }}></div>
              </div>
              <div className="eval-labels">
                <span>W</span>
                <span>B</span>
              </div>
            </div>
          </div>

          <div className="card stats-card">
            <div className="card-title">Move Quality</div>
            <div className="stats-table">
              <div className="stats-table-header">
                <span className="stats-col-label"></span>
                <span className="stats-col-player">{playerNames.white}</span>
                <span className="stats-col-icon"></span>
                <span className="stats-col-player">{playerNames.black}</span>
              </div>
              {classStats.map(({ key, label, symbol, color }) => {
                const wCount = whiteMoveStats[key] || 0;
                const bCount = blackMoveStats[key] || 0;
                return (
                  <div key={key} className="stats-table-row">
                    <span className="stats-col-label" style={{ color }}>{label}</span>
                    <span className="stats-col-player" style={{ color }}>{wCount}</span>
                    <span className="stats-col-icon">
                      <div className="stat-icon-circle" style={{ background: color }}>
                        <span>{symbol}</span>
                      </div>
                    </span>
                    <span className="stats-col-player" style={{ color }}>{bCount}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <button className="btn btn-secondary btn-full" onClick={() => setPgnMode(true)}>
            📋 Load New PGN
          </button>
        </div>

        <div className="analyze-center">
          {currentPos && (
            <div className="move-info-bar fade-in">
              {currentIndex === 0 ? (
                <span className="move-info-text">Starting Position</span>
              ) : (
                <>
                  <span className="move-color-dot" style={{ background: currentPos.color === 'w' ? '#fff' : '#333', border: '2px solid #ccc' }}></span>
                  <span className="move-info-move">{currentIndex}. {currentPos.san}</span>
                  {currentPos.classification && (() => {
                    const info = getMoveLabel(currentPos.classification);
                    return (
                      <span className="move-classification" style={{ color: info.color, background: `${info.color}15` }}>
                        {info.label} {info.text}
                      </span>
                    );
                  })()}
                  {currentPos.eval !== undefined && currentPos.eval !== null && (
                    <span className="move-eval">
                      {currentPos.eval >= 0 ? '+' : ''}{currentPos.eval?.toFixed(2)}
                    </span>
                  )}
                </>
              )}
            </div>
          )}

          <div className="board-wrapper" style={{ position: 'relative' }} ref={(el) => { if (el) window._boardEl = el; }}>
            <Chessboard
              position={currentPos?.fen || 'start'}
              arePiecesDraggable={false}
              customBoardStyle={{ borderRadius: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.15)' }}
              customDarkSquareStyle={{ backgroundColor: '#B58863' }}
              customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
            />
            {currentPos?.classification && currentIndex > 0 && currentPos?.move?.to && (() => {
              const info = getMoveLabel(currentPos.classification);
              const toSquare = currentPos.move.to;
              const file = toSquare.charCodeAt(0) - 97; // a=0, h=7
              const rank = parseInt(toSquare[1]) - 1;   // 1=0, 8=7
              const squarePct = 100 / 8;
              const left = `calc(${file * squarePct}% + ${squarePct}% - 13px)`;
              const bottom = `calc(${rank * squarePct}% + ${squarePct}% - 13px)`;
              return (
                <div style={{
                  position: 'absolute',
                  left,
                  bottom,
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: info.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  fontSize: 12,
                  fontWeight: 800,
                  zIndex: 10,
                  boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
                  pointerEvents: 'none',
                  border: '2px solid white',
                }}>
                  {info.label}
                </div>
              );
            })()}
          </div>

          <div className="nav-controls">
            <button className="nav-btn" onClick={() => goTo(0)} disabled={currentIndex === 0}>⏮</button>
            <button className="nav-btn" onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0}>◀</button>
            <span className="nav-label">{currentIndex} / {positions.length - 1}</span>
            <button className="nav-btn" onClick={() => goTo(currentIndex + 1)} disabled={currentIndex === positions.length - 1}>▶</button>
            <button className="nav-btn" onClick={() => goTo(positions.length - 1)} disabled={currentIndex === positions.length - 1}>⏭</button>
          </div>
          <div className="nav-hint">Use ← → arrow keys to navigate</div>
        </div>

        <div className="analyze-right">
          <div className="card moves-analysis-card">
            <div className="card-title">Game Moves</div>
            <div className="card-subtitle" style={{ marginBottom: 12 }}>Click any move to jump to it</div>
            <div className="analysis-moves-list">
              <div className="moves-header">
                <span className="moves-header-col">⬜ White</span>
                <span className="moves-header-col">⬛ Black</span>
              </div>
              {Array.from({ length: Math.ceil((positions.length - 1) / 2) }, (_, pairIndex) => {
                const whitePos = positions[pairIndex * 2 + 1];
                const blackPos = positions[pairIndex * 2 + 2];
                const whiteMoveNum = pairIndex * 2 + 1;
                const blackMoveNum = pairIndex * 2 + 2;
                return (
                  <div key={pairIndex} className="move-row">
                    <span className="move-pair-num">{pairIndex + 1}.</span>
                    {whitePos ? (
                      <button
                        className={`analysis-move-btn ${currentIndex === whiteMoveNum ? 'active' : ''}`}
                        onClick={() => goTo(whiteMoveNum)}
                      >
                        <span className="move-san-text">{whitePos.san}</span>
                        {whitePos.classification && (() => {
                          const info = getMoveLabel(whitePos.classification);
                          return <span className="move-badge" style={{ color: currentIndex === whiteMoveNum ? 'white' : info.color }}>{info.label}</span>;
                        })()}
                      </button>
                    ) : <span className="move-empty" />}
                    {blackPos ? (
                      <button
                        className={`analysis-move-btn ${currentIndex === blackMoveNum ? 'active' : ''}`}
                        onClick={() => goTo(blackMoveNum)}
                      >
                        <span className="move-san-text">{blackPos.san}</span>
                        {blackPos.classification && (() => {
                          const info = getMoveLabel(blackPos.classification);
                          return <span className="move-badge" style={{ color: currentIndex === blackMoveNum ? 'white' : info.color }}>{info.label}</span>;
                        })()}
                      </button>
                    ) : <span className="move-empty" />}
                  </div>
                );
              })}
            </div>
          </div>

          {!analyzing && positions.length > 1 && evalHistory.some(e => e !== null) && (
            <button className="btn btn-primary btn-full" onClick={() => runAnalysis(positions)} disabled={analyzing}>
              🔄 Re-Analyze
            </button>
          )}
          {positions.length > 1 && evalHistory.every(e => e === null) && !analyzing && (
            <button className="btn btn-primary btn-full" onClick={() => runAnalysis(positions)} disabled={!ready}>
              🔍 Run Analysis
            </button>
          )}
        </div>
      </div>
    </div>
  );
}