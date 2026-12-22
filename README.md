# LUDO PIXEL

A complete, local-first retro arcade Ludo game for desktop and mobile browsers. One human player (Red) races three autonomous CPU rivals. The project includes accurate movement rules, step-by-step SVG animation, synthesized chiptune audio, adaptive AI, campaign levels, achievements, local rankings, and resumable matches.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To make and preview a production build:

```bash
npm run build
npm run preview
```

There is no backend, account, API key, or paid service. The optional Google Fonts request has local monospace fallbacks; gameplay and synthesized audio work without it.

## Controls

### Desktop

- **Space** — roll the dice when it is your turn.
- **Arrow keys** — cycle through legal tokens.
- **Enter** — move the selected token.
- **Escape** — pause/resume, or close an open dialog.
- Every action also has a mouse-accessible button.

### Touch / mobile

- Tap **Roll Dice** or the large dice.
- Tap a glowing token or its highlighted destination to move immediately.
- The large Left, Move Token, and Right controls offer an alternative to board taps.
- The board disables browser touch gestures while interacting with it. The game uses an internal responsive scroll area on small screens rather than accidentally scrolling the page.

## Rules implemented

- Four players and four tokens per player; Red is human and Green, Yellow, and Blue are CPU controlled.
- A **6** deploys a token from base onto that player's colored start cell.
- Tokens move clockwise around the shared **52-cell circuit**.
- A move is legal only when its full dice value can be applied. Tokens already home cannot move.
- Landing on opposing tokens on a normal track cell captures all of them and returns them to their bases.
- All four colored starts and all four star cells are safe; captures cannot occur there.
- After the circuit, tokens enter their own five-cell protected home lane.
- The center requires an **exact roll**. Overshooting the center is not a legal move.
- Rolling a 6 grants another roll after the move. A capture or finishing a token also grants a bonus roll.
- Three consecutive sixes cause an immediate turn forfeit.
- If a roll has no legal moves, the turn passes automatically.
- The first player with all four tokens in the center wins; the match ends with the correct victory or defeat screen.

## CPU opponents

- **Easy:** chooses uniformly from real legal moves.
- **Medium:** values captures, safe landings, deployment, progress, and avoiding immediate threats.
- **Hard:** projects the post-move board, counts opponents that can capture a destination on their next roll, values escaping danger, protects progress, prioritizes home finishes, and always takes an immediate winning move.
- CPU personalities add distinct cautious (BIT-07), hunting (NOVA), and racing (BYTE) weightings at Medium/Hard.
- **Adaptive** campaign difficulty is Easy at level 1, Medium at level 2, and Hard from level 3 onward. A fixed difficulty can instead be selected in Settings.
- Campaign level increases after each victory, and victory rewards scale with level.

## Scoring and progression

- Movement: **10 points per square**.
- Deployment: **25 additional points**.
- Capture: **150 points per captured token**.
- Finish a token: **300 additional points**.
- Win: **1,000 + 250 × level points**.
- Profile statistics include best score, total arcade score, victories, defeats, captures, finished tokens, current/best win streak, campaign level, nine achievements, and a local top-ten leaderboard.
- Achievement rewards are added to total arcade score once. Match recording is guarded against duplicate rewards.

## Saving

`LocalStorage` holds settings, campaign progress, achievements, rankings, and the latest stable match state.

- **Continue Match** appears when a valid saved game exists.
- Stable roll/selection states autosave after changes.
- **Save & Quit** returns to the menu without deleting the active match.
- Restart starts a fresh board at the same level and difficulty.
- Finishing a match clears its active save and records its result.
- Settings includes a two-step campaign data reset.

If browser storage is blocked or full, gameplay continues in memory without crashing.

## Audio and performance

All sound effects and the optional background music are synthesized at runtime with Web Audio oscillators. Audio starts only after user interaction to comply with browser autoplay rules. Sound, music, and reduced motion can be independently changed.

The board is SVG. Only token positions change during movement, AI turns use tracked timeouts, every timeout is canceled on restart/quit/unmount, and paused timers wait instead of advancing hidden gameplay. Audio oscillator nodes disconnect after use and the music sequencer is stopped when disabled.

## Source structure

```text
src/
  App.tsx                    Application screens, input, progress recording
  components/
    Board.tsx                 SVG circuit, bases, pawns, legal targets, effects
    Dice.tsx                  Accessible animated dice and roll controls
    GameSidebar.tsx           Live turn, player, score, and move dashboard
    MainMenu.tsx              Animated arcade menu and campaign summary
    Modals.tsx                Rules, settings, records, pause, result screens
  game/
    ai.ts                     Easy/Medium/Hard legal-move evaluation
    audio.ts                  Web Audio sound effects and music sequencer
    board.ts                  52-cell geometry, safe cells, lanes, coordinates
    engine.ts                 Pure movement, capture, turn, score, win rules
    progress.ts               Achievement and match-result progression
    storage.ts                Defensive LocalStorage load/save helpers
    types.ts                  Shared TypeScript game models
    useLudo.ts                Real-time controller, AI turns, animation timers
  index.css                   Responsive 8/16-bit visual system
```

## Rule diagnostics and manual QA

Development startup runs eight deterministic engine diagnostics from `src/game/engineChecks.ts` and reports them in the browser console. They cover circuit integrity, deployment, capture scoring, safe cells, exact home, turn bonuses, automatic passing/three-six forfeits, and victory detection. The checks do not run in production.

Manual gameplay QA checklist:

1. **Deploy on six:** roll until a 6; only base deployment and legal active-token moves are offered.
2. **No six at base:** with all tokens based, non-six rolls show no legal moves and pass automatically.
3. **Capture:** land on a rival on a non-safe square; it returns to its base, +150 is awarded, and a bonus roll is granted.
4. **Safe squares:** land on a star or occupied colored start; no capture occurs.
5. **Home lane:** complete a circuit and verify entry into only the token's colored lane; rivals cannot enter or capture there.
6. **Exact finish:** near the center, rolls larger than the remaining distance are excluded; the exact roll finishes the token and grants +300 plus a bonus roll.
7. **Bonus and overload:** verify another roll after a 6, capture, or home finish; three consecutive sixes forfeit the turn.
8. **Victory/defeat:** finish all four Red tokens for victory, or allow a CPU to finish first for game over.
9. **Restart/continue:** restart for sixteen based tokens and zero match score; quit and use Continue to restore the saved position.
10. **Progress:** win to advance a level, verify higher adaptive AI, and check leaderboard/achievements after the result is recorded.
11. **Inputs:** repeat roll/select/move with keyboard only and with touch only; Escape must freeze pending AI/dice/movement timers.
