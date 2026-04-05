import { useState, useEffect, useCallback, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { useStockfish } from '../hooks/usestockfish';
import { getSkillLabel } from '../utils/chessUtils';
import './PlayPage.css';

const BOARD_THEMES = [
  { id: 'classic', label: 'Classic Brown', light: '#F0D9B5', dark: '#B58863' },
  { id: 'green', label: 'Chess.com Green', light: '#EEEED2', dark: '#769656' },
  { id: 'wood', label: 'Wood', light: '#F5DEB3', dark: '#8B4513' },
];

const PIECE_STYLES = [
  { id: 'standard', label: 'Standard' },
  { id: 'neo', label: 'Neo' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'cburnett', label: 'Burnett' },
];

const SKILL_LEVELS = [
  { value: 0, label: 'Potato 🥔', elo: '~600' },
  { value: 3, label: 'Beginner', elo: '~800' },
  { value: 5, label: 'Novice', elo: '~1000' },
  { value: 7, label: 'Casual', elo: '~1200' },
  { value: 10, label: 'Intermediate', elo: '~1500' },
  { value: 13, label: 'Advanced', elo: '~1800' },
  { value: 16, label: 'Expert', elo: '~2200' },
  { value: 18, label: 'Master', elo: '~2500' },
  { value: 20, label: 'Demon 😈', elo: '~3200' },
];
export default function PlayPage({ onAnalyzeGame, showSettings, setShowSettings }) {
  const [game, setGame] = useState(new Chess());
  const [fen, setFen] = useState('start');
  const [gameStatus, setGameStatus] = useState('idle'); // idle | playing | thinking | over
  const [playerColor, setPlayerColor] = useState('white');
  const [skillLevel, setSkillLevel] = useState(10);
  const [moveHistory, setMoveHistory] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [result, setResult] = useState(null);
  const [capturedPieces, setCapturedPieces] = useState({ white: [], black: [] });
  const [boardTheme, setBoardTheme] = useState(BOARD_THEMES[0]);
  const [pieceStyle, setPieceStyle] = useState('standard');
  const gameRef = useRef(game);
  const { ready, makeEngineMove } = useStockfish();

  gameRef.current = game;

  const getSkillInfo = () => {
    const found = SKILL_LEVELS.find(l => l.value === skillLevel);
    return found || getSkillLabel(skillLevel);
  };

  const checkGameOver = useCallback((g) => {
    if (g.isGameOver()) {
      let res = '';
      if (g.isCheckmate()) {
        res = g.turn() === 'w' ? 'Black wins by checkmate!' : 'White wins by checkmate!';
      } else if (g.isDraw()) {
        res = 'Draw!';
      } else if (g.isStalemate()) {
        res = 'Stalemate — Draw!';
      }
      setResult(res);
      setGameStatus('over');
      return true;
    }
    return false;
  }, []);

  const doEngineMove = useCallback(async (currentGame) => {
    setGameStatus('thinking');
    const move = await makeEngineMove(currentGame.fen(), skillLevel, skillLevel < 5 ? 3 : skillLevel < 10 ? 6 : 10);

    if (!move) {
      setGameStatus('playing');
      return;
    }

    const newGame = new Chess(currentGame.fen());
    const from = move.substring(0, 2);
    const to = move.substring(2, 4);
    const promotion = move[4] || 'q';

    const result = newGame.move({ from, to, to, promotion });
    if (result) {
      setGame(newGame);
      setFen(newGame.fen());
      setLastMove({ from: result.from, to: result.to });
      setMoveHistory(prev => [...prev, { move: result.san, color: 'black', fen: newGame.fen() }]);
      if (!checkGameOver(newGame)) {
        setGameStatus('playing');
      }
    } else {
      setGameStatus('playing');
    }
  }, [makeEngineMove, skillLevel, checkGameOver]);

  const onDrop = useCallback((sourceSquare, targetSquare, piece) => {
    if (gameStatus !== 'playing') return false;
    if (game.turn() !== playerColor[0]) return false;

    const newGame = new Chess(game.fen());
    let move;
    try {
      move = newGame.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      });
    } catch {
      return false;
    }

    if (!move) return false;

    setGame(newGame);
    setFen(newGame.fen());
    setLastMove({ from: move.from, to: move.to });
    setMoveHistory(prev => [...prev, { move: move.san, color: 'white', fen: newGame.fen() }]);

    if (!checkGameOver(newGame)) {
      setTimeout(() => doEngineMove(newGame), 300);
    }

    return true;
  }, [game, gameStatus, playerColor, checkGameOver, doEngineMove]);

  const startGame = () => {
    const newGame = new Chess();
    setGame(newGame);
    setFen(newGame.fen());
    setMoveHistory([]);
    setLastMove(null);
    setResult(null);
    setGameStatus('playing');
    setCapturedPieces({ white: [], black: [] });

    if (playerColor === 'black') {
      setTimeout(() => doEngineMove(newGame), 500);
    }
  };

  const handleAnalyze = () => {
    const moves = moveHistory.map(m => m.move).join(' ');
    const pgn = `1. ${moves}`;
    onAnalyzeGame(pgn, moveHistory);
  };

  const customSquareStyles = {};
  if (lastMove) {
    customSquareStyles[lastMove.from] = { backgroundColor: 'rgba(26, 115, 232, 0.25)' };
    customSquareStyles[lastMove.to] = { backgroundColor: 'rgba(26, 115, 232, 0.35)' };
  }

  const skillInfo = getSkillInfo();

  // Group moves into pairs
  const movePairs = [];
  for (let i = 0; i < moveHistory.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: moveHistory[i],
      black: moveHistory[i + 1],
    });
  }

  return (
    <div className="play-page">
      {/* Left: Settings */}
      <div className="play-sidebar left">
        {/* Difficulty */}
        <div className="card">
          <div className="card-title">Opponent Strength</div>
          <div className="card-subtitle" style={{ marginBottom: 16 }}>Drag to adjust difficulty</div>

          <div className="difficulty-display">
            <span className="difficulty-label">{skillInfo.label}</span>
            <span className="difficulty-elo">{skillInfo.elo} ELO</span>
          </div>

          <input
            type="range"
            className="slider"
            min={0}
            max={20}
            value={skillLevel}
            onChange={e => setSkillLevel(Number(e.target.value))}
            disabled={gameStatus === 'playing' || gameStatus === 'thinking'}
          />

          <div className="difficulty-markers">
            <span>Potato</span>
            <span>Demon</span>
          </div>
        </div>

        {/* Color Picker */}
        <div className="card">
          <div className="card-title">Play As</div>
          <div className="color-picker">
            <button
              className={`color-btn ${playerColor === 'white' ? 'active' : ''}`}
              onClick={() => setPlayerColor('white')}
              disabled={gameStatus === 'playing' || gameStatus === 'thinking'}
            >
              <span className="piece-icon">♔</span>
              White
            </button>
            <button
              className={`color-btn ${playerColor === 'black' ? 'active' : ''}`}
              onClick={() => setPlayerColor('black')}
              disabled={gameStatus === 'playing' || gameStatus === 'thinking'}
            >
              <span className="piece-icon dark">♚</span>
              Black
            </button>
          </div>
        </div>

        {/* Engine Status */}
        <div className="card engine-status-card">
          <div className="engine-status">
            <div className={`engine-dot ${ready ? 'ready' : 'loading'}`}></div>
            <span className="engine-label">
              {ready ? 'Stockfish Ready' : 'Loading Engine...'}
            </span>
          </div>
        </div>
      </div>

      {/* Center: Board */}
      <div className="play-center">
        {/* Opponent Info */}
        <div className="player-bar opponent">
          <div className="player-avatar dark-avatar">♟</div>
          <div>
            <div className="player-name">Stockfish</div>
            <div className="player-sub">{skillInfo.label} · {skillInfo.elo}</div>
          </div>
          {gameStatus === 'thinking' && (
            <div className="thinking-indicator pulse">thinking...</div>
          )}
        </div>

        {/* Board */}
        <div className="board-wrapper">
          <Chessboard
            position={fen}
            onPieceDrop={onDrop}
            boardOrientation={playerColor}
            arePiecesDraggable={gameStatus === 'playing'}
            customSquareStyles={customSquareStyles}
            customBoardStyle={{
              borderRadius: '12px',
              boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
            }}
            customDarkSquareStyle={{ backgroundColor: boardTheme.dark }}
            customLightSquareStyle={{ backgroundColor: boardTheme.light }}
            areArrowsAllowed
          />
        </div>

        {/* Player Info */}
        <div className="player-bar you">
          <div className="player-avatar light-avatar">♙</div>
          <div>
            <div className="player-name">You</div>
            <div className="player-sub">{playerColor === 'white' ? 'White' : 'Black'}</div>
          </div>
        </div>

        {/* Controls */}
        <div className="board-controls">
          {gameStatus === 'idle' && (
            <button className="btn btn-primary btn-full" onClick={startGame} disabled={!ready}>
              {ready ? '⚔️  Start Game' : '⏳  Loading Engine...'}
            </button>
          )}
          {(gameStatus === 'playing' || gameStatus === 'thinking') && (
            <button className="btn btn-danger btn-full" onClick={() => { setGameStatus('over'); setResult('You resigned.'); }}>
              🏳️  Resign
            </button>
          )}
          {gameStatus === 'over' && (
            <div className="game-over-controls">
              <div className="result-banner">{result}</div>
              <div className="game-over-btns">
                <button className="btn btn-primary" onClick={startGame}>
                  🔄  New Game
                </button>
                {moveHistory.length > 0 && (
                  <button className="btn btn-secondary" onClick={handleAnalyze}>
                    📊  Analyze Game
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Move History */}
      <div className="play-sidebar right">
        <div className="card moves-card">
          <div className="card-title">Move History</div>
          <div className="card-subtitle">{moveHistory.length} moves played</div>
          <div className="divider"></div>
          <div className="moves-list">
            {movePairs.length === 0 ? (
              <div className="moves-empty">No moves yet</div>
            ) : (
              movePairs.map((pair) => (
                <div key={pair.num} className="move-pair">
                  <span className="move-num">{pair.num}.</span>
                  <span className="move-san white-move">{pair.white?.move}</span>
                  <span className="move-san black-move">{pair.black?.move || ''}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="modal-overlay" onClick={() => setShowSettings(false)}>
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">⚙️ Board Settings</span>
              <button className="modal-close" onClick={() => setShowSettings(false)}>✕</button>
            </div>

            <div className="modal-section">
              <div className="input-label">Board Theme</div>
              <div className="theme-options">
                {BOARD_THEMES.map(theme => (
                  <button
                    key={theme.id}
                    className={`theme-btn ${boardTheme.id === theme.id ? 'active' : ''}`}
                    onClick={() => setBoardTheme(theme)}
                  >
                    <div className="theme-preview">
                      <div style={{ background: theme.light, flex: 1 }}></div>
                      <div style={{ background: theme.dark, flex: 1 }}></div>
                    </div>
                    <span>{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="modal-section">
              <div className="input-label">Piece Style</div>
              <div className="piece-style-options">
                {PIECE_STYLES.map(style => (
                  <button
                    key={style.id}
                    className={`piece-style-btn ${pieceStyle === style.id ? 'active' : ''}`}
                    onClick={() => setPieceStyle(style.id)}
                  >
                    {style.label}
                  </button>
                ))}
              </div>
            </div>

            <button className="btn btn-primary btn-full" onClick={() => setShowSettings(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}