// Rook score tracker, first to 500 wins.
// Two modes: 5 players (pick a partner each hand), or 4 players in 2 fixed teams.
// One sheet holds many games: after a win, the next hand starts a fresh game.

const MAX_PLAYERS = 5;
const WIN_SCORE = 500;
const HAND_POINTS = 200; // total points in every hand
const SHOOT_BID = 400;   // this bid must take every trick
const BID_STEP = 5;      // bids go up by 5
const STORAGE_KEY = "rook-game";

type Hand = {
  bid: string;     // text typed in the Bid cell
  opp: string;     // text typed in the Opp cell: a number, or "-" for no tricks
  bidder: number;  // player index, -1 = none
  partner: number; // player index, -1 = none, same as bidder = going alone
};

// "five": 5 players, the bidder picks a partner each hand.
// "teams": 4 players in 2 columns. Column 1 = players 1 & 2, column 2 = players 3 & 4.
type Mode = "five" | "teams";

type Game = {
  mode: Mode;
  names: string[]; // always 5 names; teams mode uses the first 4
  hands: Hand[];
  firstDealer: number; // who dealt hand 1 of the day, -1 = not picked
};

type HandResult = { deltas: number[]; made: boolean };

type GameResult = {
  results: (HandResult | null)[]; // per hand: null = not filled in yet
  totals: number[][];             // per hand: running totals in that hand's game
  handNumbers: number[];          // per hand: # within its game (1, 2, 3...)
  winners: number[];              // per hand: player who won on it, -1 = none
  current: number[];              // totals of the game still going
};

// ---------- Scoring (no page code) ----------

function playerCount(mode: Mode): number {
  return mode === "teams" ? 4 : 5;
}

// Teams mode: players 0 & 1 are a team, and so are 2 & 3.
function teammate(p: number): number {
  return p ^ 1;
}

// Teams mode: the partner is always the bidder's teammate.
function withPartner(hand: Hand, mode: Mode): Hand {
  if (mode !== "teams") return hand;
  return { ...hand, partner: hand.bidder < 0 ? -1 : teammate(hand.bidder) };
}

// "-" (or any dashes) means the other players took no tricks at all.
function isNoTricks(text: string): boolean {
  return /^[-–—]+$/.test(text.trim());
}

// Bids can only be 100-200 in steps of 5, or 400.
function isValidBid(text: string): boolean {
  const bid = Number(text.trim());
  return bid % BID_STEP === 0 && ((bid >= 100 && bid <= 200) || bid === SHOOT_BID);
}

// Score one hand. Returns null if the hand isn't fully filled in.
function scoreHand(hand: Hand, mode: Mode = "five"): HandResult | null {
  hand = withPartner(hand, mode);
  const bidText = hand.bid.trim();
  const oppText = hand.opp.trim();
  if (bidText === "" || oppText === "") return null;
  const players = playerCount(mode);
  if (hand.bidder < 0 || hand.partner < 0) return null;
  if (hand.bidder >= players || hand.partner >= players) return null;
  if (!isValidBid(bidText)) return null;
  const bid = Number(bidText);

  const noTricks = isNoTricks(oppText);
  const oppPoints = noTricks ? 0 : Number(oppText);
  if (!Number.isInteger(oppPoints) || oppPoints < 0 || oppPoints > HAND_POINTS) return null;

  const teamPoints = HAND_POINTS - oppPoints;
  const made = bid === SHOOT_BID ? noTricks : teamPoints >= bid;
  const madePoints = bid === SHOOT_BID ? SHOOT_BID : teamPoints; // making 400 scores 400

  const deltas: number[] = [];
  for (let p = 0; p < players; p++) {
    const onTeam = p === hand.bidder || p === hand.partner;
    deltas.push(onTeam ? (made ? madePoints : -bid) : oppPoints);
  }
  return { deltas, made };
}

// Bidder wins if they reached 500, otherwise the highest score at 500+.
// Teams mode: only the bidding team can go out, by making its bid, and the win goes to the bidder.
function findWinner(totals: number[], bidder: number, mode: Mode = "five", made = true): number {
  if (mode === "teams") return made && totals[bidder] >= WIN_SCORE ? bidder : -1;
  if (totals[bidder] >= WIN_SCORE) return bidder;
  let best = -1;
  totals.forEach((total, p) => {
    if (total >= WIN_SCORE && (best < 0 || total > totals[best])) best = p;
  });
  return best;
}

// Teams mode seating: partners sit across, so the deal goes 1, 3, 2, 4.
const TEAM_SEATS = [0, 2, 1, 3];

// The dealer moves one seat to the right every hand, all day.
// 5 players: the next column. Teams: around the table, switching teams each hand.
function dealerOf(firstDealer: number, handIndex: number, mode: Mode = "five"): number {
  const players = playerCount(mode);
  if (firstDealer < 0 || firstDealer >= players) return -1;
  if (mode === "teams") return TEAM_SEATS[(TEAM_SEATS.indexOf(firstDealer) + handIndex) % players];
  return (firstDealer + handIndex) % players;
}

type BigWinner = {
  wins: number[];    // games won per player
  points: number[];  // per player: final scores of every finished game added up
  winners: number[]; // the Big Winner (more than one only if still tied)
};

// Most games won. A tie goes to the tied player with the most total points.
// Teams mode: the whole team wins, so both teammates get the game.
function findBigWinner(result: GameResult, mode: Mode = "five"): BigWinner {
  const wins = zeros(result.current.length);
  const points = zeros(result.current.length);
  result.winners.forEach((winner, h) => {
    if (winner < 0) return;
    wins[winner]++;
    if (mode === "teams") wins[teammate(winner)]++;
    result.totals[h].forEach((total, p) => (points[p] += total));
  });

  const mostWins = Math.max(...wins);
  if (mostWins === 0) return { wins, points, winners: [] };
  const tied = wins.flatMap((w, p) => (w === mostWins ? [p] : []));
  const mostPoints = Math.max(...tied.map((p) => points[p]));
  return { wins, points, winners: tied.filter((p) => points[p] === mostPoints) };
}

function zeros(players: number): number[] {
  return new Array(players).fill(0);
}

// Score every hand in order. When someone wins, the next hand starts a fresh game.
function scoreGame(hands: Hand[], mode: Mode = "five"): GameResult {
  const players = playerCount(mode);
  const game: GameResult = { results: [], totals: [], handNumbers: [], winners: [], current: zeros(players) };
  let running = zeros(players);
  let handNumber = 0;

  hands.forEach((hand) => {
    const result = scoreHand(hand, mode);
    if (result) running = running.map((total, p) => total + result.deltas[p]);
    handNumber++;
    const winner = result ? findWinner(running, hand.bidder, mode, result.made) : -1;

    game.results.push(result);
    game.totals.push(running);
    game.handNumbers.push(handNumber);
    game.winners.push(winner);

    if (winner >= 0) {
      running = zeros(players);
      handNumber = 0;
    }
  });
  game.current = running;
  return game;
}

// ---------- Page ----------

let game: Game;

function newHand(): Hand {
  return { bid: "", opp: "", bidder: -1, partner: -1 };
}

function loadGame(): Game {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.names) && Array.isArray(saved.hands)) {
      if (typeof saved.firstDealer !== "number") saved.firstDealer = -1;
      if (saved.mode !== "teams") saved.mode = "five";
      // Older sheets saved "--": show it as "-".
      saved.hands.forEach((hand: Hand) => {
        if (isNoTricks(hand.opp)) hand.opp = "-";
      });
      return saved;
    }
  } catch {}
  return { mode: "five", names: ["", "", "", "", ""], hands: [newHand()], firstDealer: -1 };
}

function saveGame(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
  } catch {}
}

function playerName(p: number): string {
  return game.names[p].trim() || `Player ${p + 1}`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Click a player's cell: first click marks ★ bidder, next click marks ✱ partner.
// Bidder's cell cycles: ★ -> ★ alone -> clear. Partner's cell: ✱ -> clear.
function toggleMark(hand: Hand, p: number): void {
  if (hand.bidder === p && hand.partner === p) {
    hand.bidder = -1;
    hand.partner = -1;
  } else if (hand.bidder === p) {
    hand.partner = p; // going alone
  } else if (hand.partner === p) {
    hand.partner = -1;
  } else if (hand.bidder < 0) {
    hand.bidder = p;
  } else {
    hand.partner = p;
  }
}

// Teams mode: the first player of p's team (0 or 2).
function teamFirst(p: number): number {
  return p - (p % 2);
}

// Teams mode: tap a team's cell to cycle ★ first player -> ★ second player -> clear.
function toggleTeamMark(hand: Hand, team: number): void {
  const first = team * 2;
  if (hand.bidder === first) hand.bidder = first + 1;
  else if (hand.bidder === first + 1) hand.bidder = -1;
  else hand.bidder = first;
  hand.partner = hand.bidder < 0 ? -1 : teammate(hand.bidder);
}

function markText(hand: Hand, p: number): string {
  if (p === hand.bidder && p === hand.partner) return "★ alone";
  if (p === hand.bidder) return "★";
  if (p === hand.partner) return "✱";
  return "";
}

// A typed cell (Bid or Opp) that writes straight into the hand.
function inputCell(hand: Hand, field: "bid" | "opp"): HTMLTableCellElement {
  const td = el("td", field + "-col");
  const input = el("input");
  input.value = hand[field];
  input.inputMode = field === "bid" ? "numeric" : "text";
  input.setAttribute("aria-label", field === "bid" ? "Bid" : "Opp points");
  input.addEventListener("input", () => {
    // Any dashes typed in Opp become a single "-".
    if (field === "opp" && isNoTricks(input.value)) input.value = "-";
    hand[field] = input.value;
    refresh();
  });
  td.append(input);
  return td;
}

// Rebuild the whole table (after adding/deleting hands).
function buildTable(): void {
  const table = document.getElementById("sheet") as HTMLTableElement;
  const head = table.tHead!;
  const body = table.tBodies[0];
  head.innerHTML = "";
  body.innerHTML = "";

  const teams = game.mode === "teams";
  const columns = teams ? 2 : 5;

  // Header: Bid | player names (teams: 2 names per column) | Opp pts | # |
  const headRow = head.insertRow();
  headRow.append(el("th", "bid-col", "Bid"));
  for (let c = 0; c < columns; c++) {
    const th = el("th", "player-col");
    const members = teams ? [c * 2, c * 2 + 1] : [c];
    members.forEach((p) => th.append(nameInput(p)));
    headRow.append(th);
  }
  headRow.append(el("th", "opp-col", "Opp pts"), el("th", "num-col", "#"), el("th", "del-col"));

  // One row per hand, each followed by a (hidden) game-over line
  game.hands.forEach((hand, h) => {
    const row = body.insertRow();
    row.className = "hand";
    row.append(inputCell(hand, "bid"));
    for (let c = 0; c < columns; c++) {
      const td = el("td", "player-col");
      const button = el("button", "cell");
      button.type = "button";
      button.append(el("span", "dealer", "D"), el("span", "num"), el("span", "mark"));
      button.addEventListener("click", () => {
        if (teams) toggleTeamMark(hand, c);
        else toggleMark(hand, c);
        refresh();
      });
      td.append(button);
      row.append(td);
    }
    row.append(inputCell(hand, "opp"), el("td", "num-col"));

    const del = el("button", "delete", "×");
    del.type = "button";
    del.title = "Delete hand";
    del.addEventListener("click", () => deleteHand(h));
    const delCell = el("td", "del-col");
    delCell.append(del);
    row.append(delCell);

    const line = body.insertRow();
    line.className = "game-over";
    line.hidden = true;
    const lineCell = el("td");
    lineCell.colSpan = columns + 4;
    line.append(lineCell);
  });

  refresh();
}

// A player name box in the header.
function nameInput(p: number): HTMLInputElement {
  const input = el("input", "name");
  input.value = game.names[p];
  input.placeholder = `Player ${p + 1}`;
  input.setAttribute("aria-label", `Player ${p + 1} name`);
  input.addEventListener("input", () => {
    game.names[p] = input.value;
    refresh();
  });
  return input;
}

// Show a score like the paper sheet: negatives circled (no minus sign).
function showScore(span: Element, total: number | null): void {
  span.classList.toggle("neg", total !== null && total < 0);
  span.setAttribute("title", total === null ? "" : String(total));
  span.textContent = total === null ? "" : String(Math.abs(total));
}

// The last scored hand of each game is bold: it shows the current totals.
function latestHands(result: GameResult): boolean[] {
  const latest = result.results.map(() => false);
  let found = false; // already found a later scored hand in this game
  for (let h = result.results.length - 1; h >= 0; h--) {
    if (result.winners[h] >= 0) found = false; // a win ends that game
    if (result.results[h] && !found) {
      latest[h] = true;
      found = true;
    }
  }
  return latest;
}

// Recalculate every score from the current inputs (no rebuild, keeps focus).
function refresh(): void {
  const teams = game.mode === "teams";
  const result = scoreGame(game.hands, game.mode);
  const latest = latestHands(result);

  const rows = document.querySelectorAll<HTMLTableRowElement>("#sheet tbody tr.hand");
  rows.forEach((row, h) => {
    const hand = game.hands[h];
    const handResult = result.results[h];
    const winner = result.winners[h];
    row.classList.toggle("pending", handResult === null);
    row.classList.toggle("latest", latest[h]);
    row.querySelector("td.num-col")!.textContent = String(result.handNumbers[h]);

    const bidInput = row.querySelector("td.bid-col input")!;
    bidInput.classList.toggle("bad", hand.bid.trim() !== "" && !isValidBid(hand.bid));

    const dealer = dealerOf(game.firstDealer, h, game.mode);
    row.querySelectorAll("td.player-col").forEach((td, c) => {
      // Teams: column c shows team c (players 2c and 2c+1 share one score).
      const members = teams ? [c * 2, c * 2 + 1] : [c];
      const total = handResult ? result.totals[h][members[0]] : null;
      showScore(td.querySelector(".num")!, total);

      const bidderHere = members.includes(hand.bidder);
      td.querySelector(".mark")!.textContent = teams
        ? (bidderHere ? `★ ${playerName(hand.bidder)}` : "")
        : markText(hand, c);
      td.classList.toggle("team", bidderHere || members.includes(hand.partner));

      const dealerBadge = td.querySelector(".dealer") as HTMLElement;
      dealerBadge.hidden = !members.includes(dealer);
      dealerBadge.classList.toggle("wide", teams);
      dealerBadge.textContent = teams && members.includes(dealer) ? `D ${playerName(dealer)}` : "D";
    });

    // Game-over line under the winning hand
    const line = row.nextElementSibling as HTMLTableRowElement;
    line.hidden = winner < 0;
    line.cells[0].textContent = winner < 0 ? "" : teams
      ? `${playerName(teamFirst(winner))} & ${playerName(teamFirst(winner) + 1)} win with ${result.totals[h][winner]}!`
      : `${playerName(winner)} wins with ${result.totals[h][winner]}!`;
  });

  showDealer();
  saveGame();
}

// "First dealer" picker at the top, and who is dealing the newest hand.
function showDealer(): void {
  const players = playerCount(game.mode);
  const select = document.getElementById("first-dealer") as HTMLSelectElement;
  if (select.options.length !== players + 1) {
    select.innerHTML = "";
    select.append(new Option("Pick...", "-1"));
    for (let p = 0; p < players; p++) select.append(new Option("", String(p)));
  }
  for (let p = 0; p < players; p++) select.options[p + 1].text = playerName(p);
  select.value = String(game.firstDealer);
  (document.getElementById("teams-mode") as HTMLInputElement).checked = game.mode === "teams";

  const now = dealerOf(game.firstDealer, game.hands.length - 1, game.mode);
  document.getElementById("now-dealing")!.textContent = now < 0 ? "" : `Now dealing: ${playerName(now)}`;
}

// End of the day: show who won the most games.
function showBigWinner(): void {
  const big = findBigWinner(scoreGame(game.hands, game.mode), game.mode);
  const title = document.getElementById("big-winner-name")!;
  const note = document.getElementById("big-winner-note")!;
  const list = document.getElementById("big-winner-list")!;

  if (big.winners.length === 0) {
    title.textContent = "No one has won a game yet.";
    note.textContent = "";
  } else {
    title.textContent = big.winners.map(playerName).join(" & ");
    const games = big.wins[big.winners[0]];
    // Someone else won as many games but lost on points.
    const pointsDecided = big.wins.some((w, p) => w === games && !big.winners.includes(p));
    note.textContent = `${games} game${games === 1 ? "" : "s"} won` +
      (pointsDecided ? ` (tied on games, so total points decided it)` : "");
  }

  list.innerHTML = "";
  const order = big.wins.map((_, p) => p).sort((a, b) => big.wins[b] - big.wins[a] || big.points[b] - big.points[a]);
  order.forEach((p) => {
    const games = big.wins[p];
    list.append(el("li", "", `${playerName(p)}: ${games} game${games === 1 ? "" : "s"}, ${big.points[p]} pts`));
  });

  (document.getElementById("big-winner") as HTMLDialogElement).showModal();
}

function addHand(): void {
  game.hands.push(newHand());
  buildTable();
  const inputs = document.querySelectorAll<HTMLInputElement>("#sheet tbody td.bid-col input");
  inputs[inputs.length - 1].focus();
}

function deleteHand(h: number): void {
  if (!confirm("Delete this hand?")) return;
  game.hands.splice(h, 1);
  buildTable();
}

// Switch between 5 players and 4 players in teams. Clears the hands; names and dealer stay.
function setTeamsMode(on: boolean): void {
  const mode: Mode = on ? "teams" : "five";
  if (mode === game.mode) return;
  const hasHands = game.hands.some((h) => h.bid.trim() || h.opp.trim() || h.bidder >= 0 || h.partner >= 0);
  if (hasHands && !confirm("Switching players clears every hand. Player names and the dealer stay.")) {
    showDealer(); // put the checkbox back
    return;
  }
  game.mode = mode;
  game.hands = [newHand()];
  // Keep the dealer, unless it was player 5 (teams mode has 4 players).
  if (game.firstDealer >= playerCount(mode)) game.firstDealer = -1;
  buildTable();
}

// The only thing that clears the sheet.
function resetSheet(): void {
  if (!confirm("Clear every hand and start over? Player names stay.")) return;
  game.hands = [newHand()];
  game.firstDealer = -1;
  buildTable();
}

function start(): void {
  game = loadGame();
  document.getElementById("add-hand")!.addEventListener("click", addHand);
  document.getElementById("reset")!.addEventListener("click", resetSheet);
  document.getElementById("end-day")!.addEventListener("click", showBigWinner);
  document.getElementById("close-big-winner")!.addEventListener("click", () => {
    (document.getElementById("big-winner") as HTMLDialogElement).close();
  });
  document.getElementById("teams-mode")!.addEventListener("change", (event) => {
    setTeamsMode((event.target as HTMLInputElement).checked);
  });
  document.getElementById("first-dealer")!.addEventListener("change", (event) => {
    game.firstDealer = Number((event.target as HTMLSelectElement).value);
    refresh();
  });
  buildTable();
}

// Node (tests) gets the scoring functions; the browser starts the page.
declare var module: any;
if (typeof module !== "undefined") module.exports = { scoreHand, scoreGame, findWinner, toggleMark, toggleTeamMark, isValidBid, dealerOf, findBigWinner };
if (typeof document !== "undefined") start();
