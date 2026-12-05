/* Sudoku Web App - Game Logic */

// ==================== GAME STATE ====================
const state = {
  grid: [],           // 9x9 solution (0 = empty)
  puzzle: [],         // 9x9 puzzle given to user
  userGrid: [],       // 9x9 current user input (0 = empty, -1 = note mode)
  notes: {},          // cellKey -> Set of note numbers
  fixed: [],          // 9x9 boolean: true if cell is a given clue
  selected: null,     // {r, c} or null
  difficulty: 'medium',
  theme: 'light',
  notesMode: false,
  timerRunning: false,
  seconds: 0,
  timerId: null,
  history: [],        // undo stack: [{r, c, oldValue, oldNotes}]
  startTime: null,
};

const DIFFICULTY_REMOVALS = {
  easy: 30,
  medium: 40,
  hard: 50,
  expert: 60,
};

// ==================== DOM ELEMENTS ====================
const boardEl = document.getElementById('board');
const timerEl = document.getElementById('timer');
const difficultySelect = document.getElementById('difficulty');
const hintBtn = document.getElementById('hintBtn');
const undoBtn = document.getElementById('undoBtn');
const notesBtn = document.getElementById('notesBtn');
const newGameBtn = document.getElementById('newGameBtn');
const themeBtn = document.getElementById('themeBtn');
const pauseBtn = document.getElementById('pauseBtn');
const menuBtn = document.getElementById('menuBtn');

const pauseOverlay = document.getElementById('pauseOverlay');
const winOverlay = document.getElementById('winOverlay');
const menuOverlay = document.getElementById('menuOverlay');

const resumeBtn = document.getElementById('resumeBtn');
const restartBtn = document.getElementById('restartBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const menuNewGame = document.getElementById('menuNewGame');
const menuDifficulty = document.getElementById('menuDifficulty');
const menuTheme = document.getElementById('menuTheme');
const menuClose = document.getElementById('menuClose');
const menuDiffText = document.getElementById('menuDiffText');
const menuThemeText = document.getElementById('menuThemeText');

const winTimeEl = document.getElementById('winTime');
const winDifficultyEl = document.getElementById('winDifficulty');

const numButtons = document.querySelectorAll('.num-btn');

// ==================== INITIALIZATION ====================
function init() {
  loadTheme();
  setupEventListeners();
  renderBoard();
  startTimer();
}

function loadTheme() {
  const saved = localStorage.getItem('sudoku-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  state.theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', state.theme);
  updateThemeIcon();
  menuThemeText.textContent = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
}

function setupEventListeners() {
  // Header
  newGameBtn.addEventListener('click', () => startNewGame());
  themeBtn.addEventListener('click', toggleTheme);
  pauseBtn.addEventListener('click', togglePause);
  menuBtn.addEventListener('click', toggleMenu);

  // Toolbar
  difficultySelect.addEventListener('change', (e) => {
    state.difficulty = e.target.value;
    startNewGame();
  });
  hintBtn.addEventListener('click', giveHint);
  undoBtn.addEventListener('click', undo);
  notesBtn.addEventListener('click', toggleNotesMode);

  // Numpad
  numButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const num = btn.dataset.num;
      const action = btn.dataset.action;
      if (action === 'delete') {
        deleteCell();
      } else if (num) {
        inputNumber(parseInt(num, 10));
      }
    });
  });

  // Overlays
  resumeBtn.addEventListener('click', () => closeOverlay(pauseOverlay));
  restartBtn.addEventListener('click', () => {
    closeOverlay(pauseOverlay);
    startNewGame();
  });
  playAgainBtn.addEventListener('click', () => {
    closeOverlay(winOverlay);
    startNewGame();
  });
  menuNewGame.addEventListener('click', () => {
    closeOverlay(menuOverlay);
    startNewGame();
  });
  menuDifficulty.addEventListener('click', () => {
    closeOverlay(menuOverlay);
    difficultySelect.focus();
  });
  menuTheme.addEventListener('click', () => {
    closeOverlay(menuOverlay);
    toggleTheme();
  });
  menuClose.addEventListener('click', () => closeOverlay(menuOverlay));

  // Keyboard support
  document.addEventListener('keydown', handleKeyboard);

  // Click outside overlay to close (optional)
  [pauseOverlay, winOverlay, menuOverlay].forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeOverlay(overlay);
    });
  });
}

function updateThemeIcon() {
  themeBtn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  themeBtn.setAttribute('aria-label', `Toggle theme (currently ${state.theme})`);
}

function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('sudoku-theme', state.theme);
  updateThemeIcon();
  menuThemeText.textContent = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
}

// ==================== SUDOKU GENERATION ====================
function generateSudoku() {
  // Start with empty grid
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));

  // Fill diagonal 3x3 boxes first (they don't conflict)
  fillBox(grid, 0, 0);
  fillBox(grid, 3, 3);
  fillBox(grid, 6, 6);

  // Solve the rest using backtracking
  solveSudoku(grid);

  // Deep copy solution
  const solution = grid.map(row => [...row]);

  // Remove digits to create puzzle
  const puzzle = grid.map(row => [...row]);
  const removals = DIFFICULTY_REMOVALS[state.difficulty] || 40;
  let removed = 0;
  const positions = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) positions.push([r, c]);
  }
  shuffle(positions);

  for (const [r, c] of positions) {
    if (removed >= removals) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;
    removed++;
  }

  return { puzzle, solution };
}

function fillBox(grid, rowStart, colStart) {
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  shuffle(nums);
  let i = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      grid[rowStart + r][colStart + c] = nums[i++];
    }
  }
}

function solveSudoku(grid) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) {
        const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
        shuffle(nums);
        for (const num of nums) {
          if (isValid(grid, r, c, num)) {
            grid[r][c] = num;
            if (solveSudoku(grid)) return true;
            grid[r][c] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
}

function isValid(grid, r, c, num) {
  // Row
  for (let x = 0; x < 9; x++) if (grid[r][x] === num) return false;
  // Col
  for (let y = 0; y < 9; y++) if (grid[y][c] === num) return false;
  // Box
  const boxR = Math.floor(r / 3) * 3;
  const boxC = Math.floor(c / 3) * 3;
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      if (grid[boxR + y][boxC + x] === num) return false;
    }
  }
  return true;
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// ==================== BOARD RENDERING ====================
function startNewGame() {
  stopTimer();
  state.seconds = 0;
  state.history = [];
  state.notes = {};
  state.selected = null;
  state.notesMode = false;
  notesBtn.setAttribute('aria-pressed', 'false');
  notesBtn.classList.remove('notes-active');

  const { puzzle, solution } = generateSudoku();
  state.grid = solution;
  state.puzzle = puzzle;
  state.userGrid = puzzle.map(row => [...row]);
  state.fixed = puzzle.map(row => row.map(val => val !== 0));

  state.timerRunning = true;
  state.startTime = Date.now();
  updateTimerDisplay();
  state.timerId = setInterval(() => {
    state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
    updateTimerDisplay();
  }, 1000);

  renderBoard();
  closeOverlay(winOverlay);
  closeOverlay(pauseOverlay);
}

function renderBoard() {
  boardEl.innerHTML = '';
  const fragment = document.createDocumentFragment();

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Cell ${r + 1}, ${c + 1}`);
      cell.setAttribute('tabindex', '0');

      const fixed = state.fixed[r][c];
      const val = state.userGrid[r][c];
      const key = `${r},${c}`;

      if (fixed) cell.classList.add('fixed');

      // Selected highlight
      if (state.selected && state.selected.r === r && state.selected.c === c) {
        cell.classList.add('selected');
      }

      // Same number highlight
      if (state.selected && val !== 0 && !fixed) {
        const { r: sr, c: sc } = state.selected;
        const selVal = state.userGrid[sr][sc];
        if (selVal !== 0 && val === selVal) {
          cell.classList.add('same');
        }
      }

      // Error highlight
      if (!fixed && val !== 0 && isUserError(r, c, val)) {
        cell.classList.add('error');
      }

      // Notes mode rendering
      const noteSet = state.notes[key];
      if (noteSet && noteSet.size > 0 && val === 0) {
        cell.classList.add('notes');
        cell.innerHTML = '';
        for (let n = 1; n <= 9; n++) {
          const noteEl = document.createElement('span');
          noteEl.className = 'note';
          noteEl.textContent = noteSet.has(n) ? n : '';
          cell.appendChild(noteEl);
        }
      } else {
        cell.classList.remove('notes');
        cell.textContent = val !== 0 ? val : '';
      }

      cell.addEventListener('click', () => selectCell(r, c));
      cell.addEventListener('keydown', (e) => handleCellKeydown(e, r, c));
      fragment.appendChild(cell);
    }
  }

  boardEl.appendChild(fragment);
}

function selectCell(r, c) {
  if (state.selected && state.selected.r === r && state.selected.c === c) {
    state.selected = null;
  } else {
    state.selected = { r, c };
  }
  renderBoard();
}

function getCellEl(r, c) {
  return boardEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
}

// ==================== INPUT HANDLING ====================
function inputNumber(num) {
  if (!state.selected) return;
  const { r, c } = state.selected;
  if (state.fixed[r][c]) return;

  const oldVal = state.userGrid[r][c];
  const oldNotes = state.notes[`${r},${c}`] ? new Set(state.notes[`${r},${c}`]) : null;

  pushHistory(r, c, oldVal, oldNotes);

  if (state.notesMode) {
    toggleNote(r, c, num);
    state.userGrid[r][c] = 0;
  } else {
    delete state.notes[`${r},${c}`];
    state.userGrid[r][c] = num;
  }

  renderBoard();
  checkWin();
}

function deleteCell() {
  if (!state.selected) return;
  const { r, c } = state.selected;
  if (state.fixed[r][c]) return;

  const oldVal = state.userGrid[r][c];
  const oldNotes = state.notes[`${r},${c}`] ? new Set(state.notes[`${r},${c}`]) : null;

  pushHistory(r, c, oldVal, oldNotes);

  state.userGrid[r][c] = 0;
  delete state.notes[`${r},${c}`];

  renderBoard();
}

function toggleNote(r, c, num) {
  const key = `${r},${c}`;
  if (!state.notes[key]) state.notes[key] = new Set();
  const set = state.notes[key];
  if (set.has(num)) {
    set.delete(num);
    if (set.size === 0) delete state.notes[key];
  } else {
    set.add(num);
  }
}

function toggleNotesMode() {
  state.notesMode = !state.notesMode;
  notesBtn.setAttribute('aria-pressed', state.notesMode);
  if (state.notesMode) {
    notesBtn.classList.add('notes-active');
  } else {
    notesBtn.classList.remove('notes-active');
  }
}

function pushHistory(r, c, oldVal, oldNotes) {
  state.history.push({ r, c, oldVal, oldNotes });
  if (state.history.length > 50) state.history.shift(); // limit stack
}

function undo() {
  if (state.history.length === 0) return;
  const entry = state.history.pop();
  const { r, c, oldVal, oldNotes } = entry;

  state.userGrid[r][c] = oldVal;
  if (oldNotes) {
    state.notes[`${r},${c}`] = oldNotes;
  } else {
    delete state.notes[`${r},${c}`];
  }

  renderBoard();
}

function giveHint() {
  if (!state.selected) {
    // Auto-fill first empty cell
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.userGrid[r][c] === 0) {
          applyHint(r, c);
          return;
        }
      }
    }
    return;
  }

  const { r, c } = state.selected;
  if (state.userGrid[r][c] === 0) {
    applyHint(r, c);
  }
}

function applyHint(r, c) {
  if (state.fixed[r][c]) return;
  const correct = state.grid[r][c];
  state.userGrid[r][c] = correct;
  delete state.notes[`${r},${c}`];
  renderBoard();
  checkWin();
}

function isUserError(r, c, val) {
  if (val === 0) return false;
  // Check row
  for (let x = 0; x < 9; x++) if (x !== c && state.userGrid[r][x] === val) return true;
  // Check col
  for (let y = 0; y < 9; y++) if (y !== r && state.userGrid[y][c] === val) return true;
  // Check box
  const boxR = Math.floor(r / 3) * 3;
  const boxC = Math.floor(c / 3) * 3;
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      const rr = boxR + y;
      const cc = boxC + x;
      if ((rr !== r || cc !== c) && state.userGrid[rr][cc] === val) return true;
    }
  }
  return false;
}

// ==================== WIN DETECTION ====================
function checkWin() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (state.userGrid[r][c] !== state.grid[r][c]) return false;
    }
  }
  stopTimer();
  setTimeout(() => showWinOverlay(), 300);
  return true;
}

function showWinOverlay() {
  winTimeEl.textContent = formatTime(state.seconds);
  winDifficultyEl.textContent = state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
  openOverlay(winOverlay);
}

// ==================== TIMER ====================
function startTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerRunning = true;
  state.startTime = Date.now() - state.seconds * 1000;
  state.timerId = setInterval(() => {
    state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
    updateTimerDisplay();
  }, 1000);
}

function stopTimer() {
  state.timerRunning = false;
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function togglePause() {
  if (state.timerRunning) {
    stopTimer();
    openOverlay(pauseOverlay);
  } else {
    startTimer();
    closeOverlay(pauseOverlay);
  }
}

function updateTimerDisplay() {
  timerEl.textContent = formatTime(state.seconds);
}

function formatTime(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0');
  const s = (secs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// ==================== OVERLAYS ====================
function openOverlay(overlay) {
  overlay.classList.remove('hidden');
  // Small delay for transition
  requestAnimationFrame(() => {
    overlay.style.opacity = '1';
  });
}

function closeOverlay(overlay) {
  overlay.style.opacity = '0';
  setTimeout(() => {
    overlay.classList.add('hidden');
  }, 300);
}

function toggleMenu() {
  if (menuOverlay.classList.contains('hidden')) openOverlay(menuOverlay);
  else closeOverlay(menuOverlay);
}

// ==================== KEYBOARD ====================
function handleKeyboard(e) {
  if (e.key >= '1' && e.key <= '9') {
    inputNumber(parseInt(e.key, 10));
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    deleteCell();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    moveSelection(e.key);
  } else if (e.key === 'Escape') {
    state.selected = null;
    renderBoard();
  }
}

function moveSelection(key) {
  let { r, c } = state.selected || { r: 0, c: 0 };
  if (key === 'ArrowUp') r = Math.max(0, r - 1);
  if (key === 'ArrowDown') r = Math.min(8, r + 1);
  if (key === 'ArrowLeft') c = Math.max(0, c - 1);
  if (key === 'ArrowRight') c = Math.min(8, c + 1);
  selectCell(r, c);
}

function handleCellKeydown(e, r, c) {
  if (e.key >= '1' && e.key <= '9') {
    e.preventDefault();
    selectCell(r, c);
    inputNumber(parseInt(e.key, 10));
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault();
    deleteCell();
  } else if (e.key === 'Tab') {
    e.preventDefault();
    const next = e.shiftKey ? getPrevCell(r, c) : getNextCell(r, c);
    selectCell(next.r, next.c);
  }
}

function getNextCell(r, c) {
  let nr = r, nc = c + 1;
  if (nc > 8) { nr = (r + 1) % 9; nc = 0; }
  return { r: nr, c: nc };
}

function getPrevCell(r, c) {
  let nr = r, nc = c - 1;
  if (nc < 0) { nr = (r - 1 + 9) % 9; nc = 8; }
  return { r: nr, c: nc };
}

// ==================== BOOT ====================
document.addEventListener('DOMContentLoaded', init);
