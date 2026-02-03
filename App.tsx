import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
// @ts-ignore
import { GameEngine } from 'react-native-game-engine';

const { width: WINDOW_WIDTH, height: WINDOW_HEIGHT } = Dimensions.get('window');

// --- Constants ---
const ALL_COLORS = [
  { name: 'RED', value: '#FF4444' },     // L1 Start
  { name: 'BLUE', value: '#4444FF' },    // L1 Start
  { name: 'GREEN', value: '#44FF44' },   // L1 Start
  { name: 'YELLOW', value: '#FFFF44' },  // L1 Start
  { name: 'PURPLE', value: '#D044FF' },  // L2 +2
  { name: 'ORANGE', value: '#FF8844' },  // L2 +2
  { name: 'CYAN', value: '#44FFFF' },    // L3 +2
  { name: 'PINK', value: '#FF44AA' },    // L3 +2
  { name: 'LIME', value: '#88FF44' },    // L4 +2
  { name: 'GRAY', value: '#AAAAAA' },    // L4 +2
];

const BOX_SIZE = WINDOW_WIDTH * 0.35;
const GAP = 20;

// Grid Start Positions (Center)
const TOTAL_GRID_SIZE = BOX_SIZE * 2 + GAP;
const START_X = (WINDOW_WIDTH - TOTAL_GRID_SIZE) / 2;
const START_Y = (WINDOW_HEIGHT - TOTAL_GRID_SIZE) / 2 + 50;

// --- Helper Functions ---

const getTurnDuration = (boxesSolved: number) => {
  if (boxesSolved < 10) return 5000;
  if (boxesSolved < 20) return 3000;
  if (boxesSolved < 30) return 2000;
  return 1500;
};

const getLevelFromBoxes = (boxes: number) => {
  if (boxes >= 30) return 4;
  if (boxes >= 20) return 3;
  if (boxes >= 10) return 2;
  return 1;
};

const randomizeBoard = (entities: any) => {
  const state = entities.gameState;

  const newLevel = getLevelFromBoxes(state.boxesCorrect);

  if (newLevel !== state.level) {
    state.level = newLevel;
    state.showLevelUp = true;
    entities.levelUp.visible = true;
    entities.levelUp.level = newLevel;
    return entities; // ⛔ STOP – wait for user tap
  }

  // 1. Determine Active Pool (4 + (Level-1)*2)
  // Max colors = 10 (Level 4+)
  const poolSize = Math.min(ALL_COLORS.length, 4 + (newLevel - 1) * 2);
  const activePool = ALL_COLORS.slice(0, poolSize);

  // 2. Pick Word (Meaning)
  const wordObj = activePool[Math.floor(Math.random() * activePool.length)];
  state.targetWordName = wordObj.name;
  state.targetColorValue = wordObj.value;

  // 3. Pick Ink (Color)
  // Ensure Ink is from the Active Pool
  // High chance of being different (Distractor)
  let inkObj;

  // Try to pick a different color for Ink to ensure standard Stroop conflict
  const otherColors = activePool.filter(c => c.value !== wordObj.value);
  if (otherColors.length > 0 && Math.random() < 0.8) {
    inkObj = otherColors[Math.floor(Math.random() * otherColors.length)];
  } else {
    inkObj = wordObj; // Small chance of congruent (easy case)
  }
  state.inkColorValue = inkObj.value;

  // 4. Select 4 Box Colors
  // MUST include Target (Meaning) -> wordObj
  // MUST include Ink (Color) -> inkObj
  // Fill rest with random unique from ActivePool
  const required = [wordObj];
  if (inkObj.value !== wordObj.value) required.push(inkObj);

  const remainingSlots = 4 - required.length;
  // Pick randoms distinct from required
  const availableForBoxes = activePool.filter(c => !required.some(r => r.value === c.value));

  // Shuffle available to pick randoms
  const randomFillers = availableForBoxes.sort(() => 0.5 - Math.random()).slice(0, remainingSlots);

  const boxColors = [...required, ...randomFillers];
  // Verify we have 4 (Edge case: Level 1 has exactly 4 colors, so remaining are exactly enough)

  // 5. Shuffle Positions
  const shuffled = boxColors.sort(() => 0.5 - Math.random());

  entities.box0.color = shuffled[0].value;
  entities.box1.color = shuffled[1].value;
  entities.box2.color = shuffled[2].value;
  entities.box3.color = shuffled[3].value;

  state.timeLeft = getTurnDuration(state.boxesCorrect);

  return entities;
};

// --- Renderers ---

const Box = ({ position, color }: any) => {
  return (
    <View
      style={{
        position: 'absolute',
        left: position.x,
        top: position.y,
        width: BOX_SIZE,
        height: BOX_SIZE,
        backgroundColor: color,
        borderRadius: 12,
        shadowColor: color,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.6,
        shadowRadius: 10,
        elevation: 5,
        borderWidth: 2,
        borderColor: '#FFF',
      }}
    />
  );
};

const Header = ({ score, time, word, textColor }: any) => {
  // Show decimals if low time? Or specific style?
  // User asked for "5 seconds". Integer display is standard unless < 1s.
  const seconds = (time / 1000).toFixed(1);
  const isUrgent = time < 2000;

  return (
    <View style={styles.header}>
      <View style={styles.topBar}>
        <Text style={styles.statText}>SCORE: {score}</Text>
        <Text style={[styles.statText, { color: isUrgent ? 'red' : 'white' }]}>
          TIME: {seconds}s
        </Text>
      </View>
      <View style={styles.wordContainer}>
        <Text style={[styles.targetWord, { color: textColor }]}>{word}</Text>
        <Text style={styles.subText}>Tap the matching color!</Text>
      </View>
    </View>
  );
};

const Overlay = ({ visible, score, reason }: any) => {
  if (!visible) return null;
  return (
    <View style={styles.overlay}>
      <Text style={styles.gameOverTitle}>GAME OVER</Text>
      <Text style={styles.reasonText}>{reason === 'TIMEOUT' ? 'Time Up!' : 'Wrong Color!'}</Text>
      <Text style={styles.finalScore}>Score: {score}</Text>
      <View style={styles.btn}>
        <Text style={styles.btnText}>Tap anywhere to Restart</Text>
      </View>
    </View>
  );
};



// --- Systems ---

const InputSystem = (entities: any, { touches }: any) => {
  const state = entities.gameState;
  const now = Date.now();

  if (state.showLevelUp) {
    const tap = touches.find((t: any) => t.type === 'start');
    if (tap) {
      state.showLevelUp = false;
      entities.levelUp.visible = false;
      state.timeLeft = getTurnDuration(state.boxesCorrect);
      randomizeBoard(entities);
    }
    return entities;
  }

  // Handle Restart
  if (state.gameOver) {
    // Cooldown check (1 second)
    if (state.gameOverTimestamp && now - state.gameOverTimestamp < 1000) {
      return entities;
    }

    const press = touches.find((t: any) => t.type === 'start' || t.type === 'press');
    if (press) {
      // Reset Game
      state.score = 0;
      state.boxesCorrect = 0;
      state.level = 1;
      state.showLevelUp = false;
      entities.levelUp.visible = false;
      state.gameOver = false;
      state.gameOverReason = '';
      randomizeBoard(entities);
    }
    return entities;
  }

  // Handle Gameplay Taps
  const startTap = touches.find((t: any) => t.type === 'start');
  if (startTap) {
    const { pageX, pageY } = startTap.event;

    let hit = false;
    ['box0', 'box1', 'box2', 'box3'].forEach((key) => {
      if (hit) return; // Prevent multiple hits
      const box = entities[key];
      if (
        pageX >= box.position.x &&
        pageX <= box.position.x + BOX_SIZE &&
        pageY >= box.position.y &&
        pageY <= box.position.y + BOX_SIZE
      ) {
        hit = true;
        if (box.color === state.targetColorValue) {
          // Correct
          state.score += 10;
          state.boxesCorrect += 1;
          randomizeBoard(entities);
        } else {
          // Wrong - GAME OVER
          state.gameOver = true;
          state.gameOverReason = 'WRONG';
          state.gameOverTimestamp = Date.now();
        }
      }
    });
  }

  return entities;
};

const TimerSystem = (entities: any, { time }: any) => {
  const state = entities.gameState;
  if (!state.gameOver && !state.showLevelUp) {
    state.timeLeft -= time.delta;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.gameOver = true;
      state.gameOverReason = 'TIMEOUT';
      state.gameOverTimestamp = Date.now();
    }
  }
  return entities;
};

const RenderSyncSystem = (entities: any) => {
  const state = entities.gameState;

  entities.header.score = state.score;
  entities.header.time = state.timeLeft;
  entities.header.word = state.targetWordName;
  entities.header.textColor = state.inkColorValue;

  entities.overlay.visible = state.gameOver;
  entities.overlay.score = state.score;
  entities.overlay.reason = state.gameOverReason;

  entities.levelUp.visible = state.showLevelUp;
  entities.levelUp.level = state.level;

  return entities;
};

const LevelUpOverlay = ({ visible, level }: any) => {
  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Text style={[styles.gameOverTitle, { color: 'green' }]}>Level {level}</Text>
      <Text style={styles.subText}>Tap to continue</Text>
    </View>
  );
};

// --- Main App ---

export default function App() {
  const initialEntities = {
    gameState: {
      score: 0,
      boxesCorrect: 0,
      timeLeft: 5000,
      gameOver: false,
      gameOverReason: '',
      gameOverTimestamp: 0,
      targetWordName: '',
      targetColorValue: '',
      inkColorValue: '',

      level: 1,
      showLevelUp: false,
    },
    header: { renderer: Header },
    // Grid
    box0: { position: { x: START_X, y: START_Y }, color: '#333', renderer: Box },
    box1: { position: { x: START_X + BOX_SIZE + GAP, y: START_Y }, color: '#333', renderer: Box },
    box2: { position: { x: START_X, y: START_Y + BOX_SIZE + GAP }, color: '#333', renderer: Box },
    box3: { position: { x: START_X + BOX_SIZE + GAP, y: START_Y + BOX_SIZE + GAP }, color: '#333', renderer: Box },

    overlay: { visible: false, score: 0, reason: '', renderer: Overlay },
    levelUp: {
      visible: false,
      level: 1,
      renderer: LevelUpOverlay,
    },
  };

  randomizeBoard(initialEntities);

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <GameEngine
        style={styles.engine}
        systems={[InputSystem, TimerSystem, RenderSyncSystem]}
        entities={initialEntities}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  engine: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: WINDOW_WIDTH,
    paddingTop: 40,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  statText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: 'monospace',
  },
  wordContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  targetWord: {
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  subText: {
    color: '#888',
    marginTop: 5,
    fontSize: 14,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    elevation: 100,
  },
  gameOverTitle: {
    color: '#FF4444',
    fontSize: 40,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  reasonText: {
    color: '#FFF',
    fontSize: 24,
    marginBottom: 10,
    fontWeight: '300',
  },
  finalScore: {
    color: '#FFF',
    fontSize: 32,
    marginBottom: 40,
    fontWeight: 'bold',
  },
  btn: {
    paddingVertical: 15,
    paddingHorizontal: 30,
    backgroundColor: '#333',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#555',
  },
  btnText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '600',
  },
});
