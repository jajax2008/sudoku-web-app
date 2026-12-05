/* Sudoku Web App — Premium Pro Max Edition */

// ==================== GAME STATE ====================
const state = {
  grid: [],           // 9x9 solution
  puzzle: [],         // 9x9 puzzle
  userGrid: [],       // 9x9 current user input
  notes: {},          // cellKey -> Set of note numbers
  fixed: [],          // 9x9 boolean
  selected: null,     // {r, c}
  difficulty: 'medium',
  theme: 'light',
  notesMode: false,
  timerRunning: false,
  seconds: 0,
  timerId: null,
  history: [],        // undo stack
  startTime: null,
};

const DIFFICULTY_REMOVALS = { easy: 30, medium: 40, hard: 50, expert: 60 };

// ==================== DOM ELEMENTS ====================
const boardEl = document.getElementById('board');
const timerEl = document.getElementById('timer');
const difficultySelect = document.getElementById('difficulty');
const hintBtn = document.getElementById('hintBtn');
const undoBtn = document.getElementById('undoBtn');
const eraseBtn = document.getElementById('eraseBtn');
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
const confettiCanvas = document.getElementById('confetti');

// ==================== CONFETTI SYSTEM ====================
const confetti = (() => {
  const canvas = confettiCanvas;
  const ctx = canvas ? canvas.getContext('2d') : null;
  let particles = [];
  let animationId;
  let width, height;

  function resize() {
    if (!canvas) return;
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  const colors = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#818cf8', '#34d399', '#fbbf24', '#f87171'];

  class Particle {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.size = Math.random() * 6 + 4;
      this.speedX = (Math.random() - 0.5) * 12;
      this.speedY = (Math.random() - 0.5) * 12 - 5;
      this.gravity = 0.4;
      this.color = colors[Math.floor(Math.random() * colors.length)];
      this.rotation = Math.random() * 360;
      this.rotationSpeed = (Math.random() - 0.5) * 20;
      this.life = 1;
      this.decay = Math.random() * 0.015 + 0.01;
      this.shape = Math.random() > 0.5 ? 'square' : 'circle';
    }
    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      this.speedY += this.gravity;
      this.rotation += this.rotationSpeed;
      this.life -= this.decay;
    }
    draw() {
      if (!ctx) return;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate((this.rotation * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, this.life);
      ctx.fillStyle = this.color;
      if (this.shape === 'square') {
        ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, this.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function burst(x, y, count = 120) {
    for (let i = 0; i < count; i++) {
      particles.push(new Particle(x, y));
    }
    if (!animationId) animate();
  }

  function animate() {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
      p.update();
      p.draw();
    });
    if (particles.length > 0) {
      animationId = requestAnimationFrame(animate);
    } else {
      animationId = null;
      ctx.clearRect(0, 0, width, height);
    }
  }

  return { burst };
})();

// ==================== INITIALIZATION ====================
function init() {
  loadTheme();
  setupEventListeners();
  startNewGame();
}

function loadTheme() {
  const saved = localStorage.getItem('sudoku-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  state.theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', state.theme);
  updateThemeIcon();
  if (menuThemeText) menuThemeText.textContent = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
}

function setupEventListeners() {
  newGameBtn.addEventListener('click', () => startNewGame());
  themeBtn.addEventListener('click', () => toggleTheme());
  pauseBtn.addEventListener('click', () => togglePause());
  menuBtn.addEventListener('click', () => toggleMenu());

  difficultySelect.addEventListener('change', (e) => {
    state.difficulty = e.target.value;
    if (menuDiffText) menuDiffText.textContent = state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
    startNewGame();
  });

  hintBtn.addEventListener('click', () => giveHint());
  undoBtn.addEventListener('click', () => undo());
  if (eraseBtn) eraseBtn.addEventListener('click', () => deleteCell());
  notesBtn.addEventListener('click', () => toggleNotesMode());

  numButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const num = btn.dataset.num;
      if (num) inputNumber(parseInt(num, 10));
    });
  });

  resumeBtn.addEventListener('click', () => { startTimer(); closeOverlay(pauseOverlay); });
  restartBtn.addEventListener('click', () => { closeOverlay(pauseOverlay); startNewGame(); });
  playAgainBtn.addEventListener('click', () => { closeOverlay(winOverlay); startNewGame(); });
  menuNewGame.addEventListener('click', () => { closeOverlay(menuOverlay); startNewGame(); });
  menuDifficulty.addEventListener('click', () => { closeOverlay(menuOverlay); difficultySelect.focus(); });
  menuTheme.addEventListener('click', () => { closeOverlay(menuOverlay); toggleTheme(); });
  menuClose.addEventListener('click', () => closeOverlay(menuOverlay));

  document.addEventListener('keydown', handleKeyboard);

  [pauseOverlay, winOverlay, menuOverlay].forEach(overlay => {
    if (overlay) {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeOverlay(overlay);
      });
    }
  });
}

function updateThemeIcon() {
  themeBtn.innerHTML = state.theme === 'dark'
    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79"/></svg>';
  themeBtn.setAttribute('aria-label', `Toggle theme (currently ${state.theme})`);
}

function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('sudoku-theme', state.theme);
  updateThemeIcon();
  if (menuThemeText) menuThemeText.textContent = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
}

// ==================== SUDOKU GENERATION ====================
function generateSudoku() {
  // Generate a guaranteed complete, valid Sudoku grid
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  solveSudoku(grid);

  const solution = grid.map(row => [...row]);
  const puzzle = grid.map(row => [...row]);
  const removals = DIFFICULTY_REMOVALS[state.difficulty] || 40;
  let removed = 0;
  const positions = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      positions.push([r, c]);
    }
  }
  shuffle(positions);
  for (const [r, c] of positions) {
    if (removed >= removals) break;
    puzzle[r][c] = 0;
    removed++;
  }
  return { puzzle, solution };
}

function solveSudoku(grid) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) {
        const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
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
  for (let x = 0; x < 9; x++) if (grid[r][x] === num) return false;
  for (let y = 0; y < 9; y++) if (grid[y][c] === num) return false;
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

  startTimer();
  renderBoard({ stagger: true });
  updateNumpadCounts();
  closeOverlay(winOverlay);
  closeOverlay(pauseOverlay);
}

function renderBoard({ stagger = false } = {}) {
  boardEl.innerHTML = '';
  const fragment = document.createDocumentFragment();
  const sel = state.selected;
  const selVal = sel ? state.userGrid[sel.r][sel.c] : 0;
  const selBoxR = sel ? Math.floor(sel.r / 3) * 3 : -1;
  const selBoxC = sel ? Math.floor(sel.c / 3) * 3 : -1;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Cell row ${r + 1}, column ${c + 1}`);
      cell.setAttribute('tabindex', '0');

      const fixed = state.fixed[r][c];
      const val = state.userGrid[r][c];
      const key = `${r},${c}`;

      if (fixed) cell.classList.add('fixed');

      if (sel) {
        // Selected Cell
        if (sel.r === r && sel.c === c) {
          cell.classList.add('selected');
        } else {
          // Row, Column, 3x3 Box Highlight
          const inSameRow = sel.r === r;
          const inSameCol = sel.c === c;
          const inSameBox = Math.floor(r / 3) * 3 === selBoxR && Math.floor(c / 3) * 3 === selBoxC;
          if (inSameRow || inSameCol || inSameBox) {
            cell.classList.add('highlight');
          }
        }

        // Highlight identical numbers across board
        if (selVal !== 0 && val === selVal) {
          cell.classList.add('same');
        }
      }

      if (!fixed && val !== 0 && isUserError(r, c, val)) {
        cell.classList.add('error');
      }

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

      if (stagger) {
        cell.style.animationDelay = `${(r * 9 + c) * 6}ms`;
        cell.classList.add('animate-scale-in');
      }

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
    popCell(r, c);
  }

  renderBoard();
  updateNumpadCounts();
  checkWin();
}

function popCell(r, c) {
  const el = getCellEl(r, c);
  if (!el) return;
  el.style.transform = 'scale(1.12)';
  el.style.transition = 'transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1)';
  setTimeout(() => { el.style.transform = ''; }, 150);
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
  updateNumpadCounts();
}

function toggleNote(r, c, num) {
  const key = `${r},${c}`;
  if (!state.notes[key]) state.notes[key] = new Set();
  const set = state.notes[key];
  if (set.has(num)) set.delete(num);
  else set.add(num);
  if (set.size === 0) delete state.notes[key];
}

function toggleNotesMode() {
  state.notesMode = !state.notesMode;
  notesBtn.setAttribute('aria-pressed', state.notesMode);
  if (state.notesMode) notesBtn.classList.add('notes-active');
  else notesBtn.classList.remove('notes-active');
}

function pushHistory(r, c, oldVal, oldNotes) {
  state.history.push({ r, c, oldVal, oldNotes });
  if (state.history.length > 50) state.history.shift();
}

function undo() {
  if (state.history.length === 0) return;
  const entry = state.history.pop();
  const { r, c, oldVal, oldNotes } = entry;
  state.userGrid[r][c] = oldVal;
  if (oldNotes) state.notes[`${r},${c}`] = oldNotes;
  else delete state.notes[`${r},${c}`];
  renderBoard();
  updateNumpadCounts();
}

function giveHint() {
  if (!state.selected) {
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
  if (!state.fixed[r][c]) applyHint(r, c);
}

function applyHint(r, c) {
  state.userGrid[r][c] = state.grid[r][c];
  delete state.notes[`${r},${c}`];
  popCell(r, c);
  renderBoard();
  updateNumpadCounts();
  checkWin();
}

function isUserError(r, c, val) {
  if (val === 0) return false;
  for (let x = 0; x < 9; x++) if (x !== c && state.userGrid[r][x] === val) return true;
  for (let y = 0; y < 9; y++) if (y !== r && state.userGrid[y][c] === val) return true;
  const boxR = Math.floor(r / 3) * 3;
  const boxC = Math.floor(c / 3) * 3;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const rr = boxR + y, cc = boxC + x;
    if ((rr !== r || cc !== c) && state.userGrid[rr][cc] === val) return true;
  }
  return false;
}

function updateNumpadCounts() {
  const counts = Array(10).fill(0);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const val = state.userGrid[r][c];
      if (val >= 1 && val <= 9) counts[val]++;
    }
  }
  for (let n = 1; n <= 9; n++) {
    const remaining = 9 - counts[n];
    const countEl = document.getElementById(`count-${n}`);
    const btnEl = document.querySelector(`.num-btn[data-num="${n}"]`);
    if (countEl) countEl.textContent = Math.max(0, remaining);
    if (btnEl) {
      if (remaining <= 0) {
        btnEl.classList.add('completed');
      } else {
        btnEl.classList.remove('completed');
      }
    }
  }
}

// ==================== WIN DETECTION ====================
function checkWin() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (state.userGrid[r][c] !== state.grid[r][c]) return false;
    }
  }
  stopTimer();
  setTimeout(() => {
    showWinOverlay();
    const boardRect = boardEl.getBoundingClientRect();
    confetti.burst(boardRect.left + boardRect.width / 2, boardRect.top + boardRect.height / 2, 160);
  }, 300);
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
  timerEl.classList.remove('paused');
  state.timerId = setInterval(() => {
    state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
    updateTimerDisplay();
  }, 1000);
}

function stopTimer() {
  state.timerRunning = false;
  timerEl.classList.add('paused');
  if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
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

function updateTimerDisplay() { timerEl.textContent = formatTime(state.seconds); }
function formatTime(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0');
  const s = (secs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// ==================== OVERLAYS ====================
function openOverlay(overlay) {
  if (!overlay) return;
  overlay.classList.remove('hidden');
}

function closeOverlay(overlay) {
  if (!overlay) return;
  overlay.classList.add('hidden');
}

function toggleMenu() {
  if (menuOverlay.classList.contains('hidden')) {
    stopTimer();
    openOverlay(menuOverlay);
  } else {
    startTimer();
    closeOverlay(menuOverlay);
  }
}

// ==================== KEYBOARD ====================
function handleKeyboard(e) {
  if (e.key >= '1' && e.key <= '9') inputNumber(parseInt(e.key, 10));
  else if (e.key === 'Backspace' || e.key === 'Delete') deleteCell();
  else if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); moveSelection(e.key); }
  else if (e.key === 'Escape') { state.selected = null; renderBoard(); }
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
  if (e.key >= '1' && e.key <= '9') { e.preventDefault(); selectCell(r, c); inputNumber(parseInt(e.key, 10)); }
  else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deleteCell(); }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const next = e.shiftKey ? getPrevCell(r, c) : getNextCell(r, c);
    selectCell(next.r, next.c);
  }
}

function getNextCell(r, c) { let nr = r, nc = c + 1; if (nc > 8) { nr = (r + 1) % 9; nc = 0; } return { r: nr, c: nc }; }
function getPrevCell(r, c) { let nr = r, nc = c + 1; if (nc < 0) { nr = (r - 1 + 9) % 9; nc = 8; } return { r: nr, c: nc }; }

// ==================== BOOT ====================
document.addEventListener('DOMContentLoaded', init);
