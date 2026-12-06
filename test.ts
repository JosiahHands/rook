// Scoring tests. Run: npm test
export {};
declare function require(path: string): any;
declare const process: { exitCode: number };

const rook: {
  scoreHand: typeof scoreHand;
  scoreGame: typeof scoreGame;
  toggleMark: typeof toggleMark;
  toggleTeamMark: typeof toggleTeamMark;
  isValidBid: typeof isValidBid;
  dealerOf: typeof dealerOf;
  findBigWinner: typeof findBigWinner;
} = require("./script.js");

let failures = 0;

function check(name: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) {
    failures++;
    console.log(`      expected ${JSON.stringify(expected)}`);
    console.log(`      got      ${JSON.stringify(actual)}`);
  }
}

function hand(bid: string, bidder: number, partner: number, opp: string): Hand {
  return { bid, bidder, partner, opp };
}

// Players: 0 Josiah, 1 Uncle Victor, 2 Bobby, 3 Dad, 4 Kara
const J = 0, V = 1, B = 2, D = 3, K = 4;

// ---- example.pdf, hand by hand ----
const sheet = [
  hand("175", V, K, "30"),
  hand("175", D, B, "-"),
  hand("400", D, K, "25"),
  hand("180", V, D, "20"),
  hand("180", D, V, "-"),
];
const sheetResult = rook.scoreGame(sheet);
check("sheet hand 1", sheetResult.totals[0], [30, -175, 30, 30, -175]);
check("sheet hand 2", sheetResult.totals[1], [30, -175, 230, 230, -175]);
check("sheet hand 3", sheetResult.totals[2], [55, -150, 255, -170, -575]);
check("sheet hand 4", sheetResult.totals[3], [75, 30, 275, 10, -555]);
check("sheet hand 5", sheetResult.totals[4], [75, 230, 275, 210, -555]);
check("sheet no winner", sheetResult.winners, [-1, -1, -1, -1, -1]);

// ---- single hands ----
check("make bid exactly", rook.scoreHand(hand("180", J, B, "20"))?.deltas, [180, 20, 180, 20, 20]);
check("miss bid by 5", rook.scoreHand(hand("185", J, B, "20"))?.deltas, [-185, 20, -185, 20, 20]);
check("- gives team 200", rook.scoreHand(hand("150", J, B, "-"))?.deltas, [200, 0, 200, 0, 0]);
check("0 also gives team 200", rook.scoreHand(hand("150", J, B, "0"))?.deltas, [200, 0, 200, 0, 0]);
check("em dash works like -", rook.scoreHand(hand("150", J, B, "—"))?.deltas, [200, 0, 200, 0, 0]);
check("400 with - scores 400", rook.scoreHand(hand("400", J, B, "-"))?.deltas, [400, 0, 400, 0, 0]);
check("400 with 0 loses", rook.scoreHand(hand("400", J, B, "0"))?.deltas, [-400, 0, -400, 0, 0]);
check("400 with 5 loses", rook.scoreHand(hand("400", J, B, "5"))?.deltas, [-400, 5, -400, 5, 5]);

// ---- going alone (partner = bidder) ----
check("alone makes bid", rook.scoreHand(hand("150", J, J, "50"))?.deltas, [150, 50, 50, 50, 50]);
check("alone misses bid", rook.scoreHand(hand("180", J, J, "50"))?.deltas, [-180, 50, 50, 50, 50]);
check("alone makes 400", rook.scoreHand(hand("400", J, J, "-"))?.deltas, [400, 0, 0, 0, 0]);

// ---- tapping cells ----
const taps = hand("", -1, -1, "");
const tap = (p: number) => { rook.toggleMark(taps, p); return [taps.bidder, taps.partner]; };
check("tap 1: bidder", tap(J), [J, -1]);
check("tap 2: partner", tap(B), [J, B]);
check("tap partner: clears partner", tap(B), [J, -1]);
check("tap bidder: alone", tap(J), [J, J]);
check("tap other while alone: becomes partner", tap(D), [J, D]);
check("tap bidder again: alone", tap(J), [J, J]);
check("tap bidder while alone: clears", tap(J), [-1, -1]);

// ---- unfinished / bad hands score nothing ----
check("no bidder", rook.scoreHand(hand("150", -1, B, "20")), null);
check("no partner", rook.scoreHand(hand("150", J, -1, "20")), null);
check("no bid", rook.scoreHand(hand("", J, B, "20")), null);
check("no opp", rook.scoreHand(hand("150", J, B, "")), null);
check("opp not a number", rook.scoreHand(hand("150", J, B, "abc")), null);
check("opp over 200", rook.scoreHand(hand("150", J, B, "250")), null);
check("bid 95 not allowed", rook.scoreHand(hand("95", J, B, "20")), null);
check("bid 205 not allowed", rook.scoreHand(hand("205", J, B, "20")), null);
check("bid 300 not allowed", rook.scoreHand(hand("300", J, B, "-")), null);
check("bids 100, 200, 400 allowed", ["100", "200", "400"].map(rook.isValidBid), [true, true, true]);
check("bids go up by 5", ["105", "195", "101", "152", "199", "150.5"].map(rook.isValidBid), [true, true, false, false, false, false]);
check("bid 152 scores nothing", rook.scoreHand(hand("152", J, B, "20")), null);
check("old -- still works", rook.scoreHand(hand("400", J, B, "--"))?.deltas, [400, 0, 400, 0, 0]);
check("unfinished hand keeps totals", rook.scoreGame([hand("180", J, B, "20"), hand("", -1, -1, "")]).totals[1], [180, 20, 180, 20, 20]);

// ---- winning ----
const lead = [hand("150", J, V, "-"), hand("150", J, B, "-"), hand("150", B, K, "-")];
// totals now: J 400, V 200, B 400, D 0, K 200
const bidderWins = rook.scoreGame([...lead, hand("150", B, J, "-")]); // J 600, B 600
check("bidder wins on tie", bidderWins.winners[3], B);

const notBidder = rook.scoreGame([...lead, hand("185", D, K, "120")]);
// D/K set: J 520, V 320, B 520 -> bidder D not out -> highest (first of tie)
check("bidder set, highest wins", notBidder.winners[3], J);

const clearHigh = rook.scoreGame([hand("150", J, V, "-"), hand("150", J, B, "-"), hand("185", D, K, "120")]);
// J 520, V 320, B 320 -> J only one over 500
check("non-bidder over 500 wins", clearHigh.winners[2], J);

const notYet = rook.scoreGame([hand("150", J, B, "-"), hand("150", J, B, "-")]);
check("no one at 500 yet", notYet.winners, [-1, -1]);
check("game still going: current totals", notYet.current, [400, 0, 400, 0, 0]);

// ---- fresh game after a win ----
const twoGames = rook.scoreGame([...lead, hand("150", J, B, "-"), hand("150", B, V, "20")]);
check("J wins at hand 4", twoGames.winners, [-1, -1, -1, J, -1]);
check("hand after win starts at 0", twoGames.totals[4], [20, 180, 180, 20, 20]);
check("hand numbers restart", twoGames.handNumbers, [1, 2, 3, 4, 1]);
check("current = new game", twoGames.current, [20, 180, 180, 20, 20]);
check("right after a win, current is 0", bidderWins.current, [0, 0, 0, 0, 0]);

// ---- dealer ----
check("no dealer picked", rook.dealerOf(-1, 3), -1);
check("dealer cycles left to right", [0, 1, 2, 3, 4, 5, 6].map((h) => rook.dealerOf(B, h)), [B, D, K, J, V, B, D]);

// ---- Big Winner ----
const win = (bidder: number, partner: number) => hand("200", bidder, partner, "-"); // +200 to the team
const noGames = rook.findBigWinner(rook.scoreGame(sheet));
check("no games won: no Big Winner", noGames.winners, []);

// J wins two games, B wins one
const day = rook.scoreGame([win(J, B), win(J, B), win(J, V), win(J, B), win(B, V), win(B, V), win(J, K), win(J, K), win(J, K)]);
const big = rook.findBigWinner(day);
check("games won", big.wins, [2, 0, 1, 0, 0]);
check("most games wins", big.winners, [J]);

// J and B each win one game; B's points are higher
const tieDay = rook.scoreGame([win(J, K), win(J, K), win(J, K), win(B, V), win(B, D), win(B, V)]);
const tie = rook.findBigWinner(tieDay);
check("tied games", tie.wins, [1, 0, 1, 0, 0]);
check("tie points", tie.points, [600, 400, 600, 200, 600]);
check("still tied on points: both", tie.winners, [J, B]);

// same, but B finishes game 2 with 800 (a made 400 bid)
const tieDay2 = rook.scoreGame([win(J, K), win(J, K), win(J, K), win(B, V), win(B, D), hand("400", B, V, "-")]);
check("tie points 2", rook.findBigWinner(tieDay2).points, [600, 600, 800, 200, 600]);
check("tie broken by points", rook.findBigWinner(tieDay2).winners, [B]);

// ---- 4 players, 2 teams (players 0 & 1 vs 2 & 3) ----
// partner is ignored in teams mode: it's always the bidder's teammate
check("teams: bidder's teammate scores too", rook.scoreHand(hand("150", 1, -1, "40"), "teams")?.deltas, [160, 160, 40, 40]);
check("teams: wrong partner is ignored", rook.scoreHand(hand("150", 2, 0, "40"), "teams")?.deltas, [40, 40, 160, 160]);
check("teams: missed bid", rook.scoreHand(hand("180", 3, 3, "40"), "teams")?.deltas, [40, 40, -180, -180]);
check("teams: 400 with -", rook.scoreHand(hand("400", 0, -1, "-"), "teams")?.deltas, [400, 400, 0, 0]);
check("teams: player 5 can't bid", rook.scoreHand(hand("150", 4, -1, "40"), "teams"), null);

const teamTaps = hand("", -1, -1, "");
const teamTap = (t: number) => { rook.toggleTeamMark(teamTaps, t); return [teamTaps.bidder, teamTaps.partner]; };
check("team tap 1: first player bids", teamTap(1), [2, 3]);
check("team tap 2: other player bids", teamTap(1), [3, 2]);
check("team tap 3: clears", teamTap(1), [-1, -1]);
check("tap other team: it bids", (teamTap(1), teamTap(0)), [0, 1]);

// Team 2 (players 2 & 3) climbs past 500 on opp points while team 1 bids:
// they don't go out until they win on their own bid.
const teamGame = rook.scoreGame([
  hand("150", 2, -1, "-"), hand("150", 3, -1, "-"),      // team 2: 400
  hand("100", 0, -1, "100"),                              // team 1 makes 100, team 2 gets 100 -> 500
  hand("100", 2, -1, "60"),                               // team 2 bids and makes it: 640, winner = bidder 2
  hand("150", 1, -1, "30"),                               // fresh game
], "teams");
check("teams: totals shared by teammates", teamGame.totals[1], [0, 0, 400, 400]);
check("teams: not out on opp points", teamGame.winners[2], -1);
check("teams: bidder wins when team goes out", teamGame.winners[3], 2);
check("teams: fresh game after a win", teamGame.totals[4], [170, 170, 30, 30]);

// Team 1 gets to 600 on opp points, then bids and misses: 600 - 100 = 500, but a missed bid can't go out.
const missedBid = rook.scoreGame([
  hand("150", 2, -1, "100"), hand("150", 2, -1, "100"), hand("150", 2, -1, "100"),
  hand("150", 2, -1, "100"), hand("150", 2, -1, "100"), hand("150", 2, -1, "100"), // team 1: 600, team 2: -900
  hand("100", 0, -1, "110"),                                                          // team 1 misses: 500
], "teams");
check("teams: 500 after a missed bid", missedBid.totals[6], [500, 500, -790, -790]);
check("teams: missed bid doesn't go out", missedBid.winners[6], -1);

// Each team wins a game; team 2 has more points, so both of its players are the Big Winner.
const teamDay = rook.scoreGame([
  hand("200", 0, -1, "-"), hand("200", 1, -1, "-"), hand("100", 0, -1, "-"), // team 1 out with 600
  hand("400", 3, -1, "-"), hand("400", 2, -1, "-"),                           // team 2 out with 800
  hand("150", 1, -1, "-"),                                                    // game 3 in progress
], "teams");
const teamDayBig = rook.findBigWinner(teamDay, "teams");
check("teams: each team won a game", teamDayBig.wins, [1, 1, 1, 1]);
check("teams: points per player", teamDayBig.points, [600, 600, 800, 800]);
check("teams: tie on games goes to the team with more points", teamDayBig.winners, [2, 3]);

// the deal keeps going around the table after a team wins
check("teams: dealer keeps going after a win", [3, 4, 5].map((h) => rook.dealerOf(0, h, "teams")), [3, 0, 2]);

check("teams: dealer goes around the table", [0, 1, 2, 3, 4].map((h) => rook.dealerOf(1, h, "teams")), [1, 3, 0, 2, 1]);
check("teams: no player 5 dealer", rook.dealerOf(4, 0, "teams"), -1);

const teamBig = rook.findBigWinner(teamGame, "teams");
check("teams: Big Winner counts both teammates", teamBig.wins, [0, 0, 1, 1]);
check("teams: the winning team is the Big Winner", teamBig.winners, [2, 3]);
check("teams: Big Winner points per player", teamBig.points, [160, 160, 640, 640]);

console.log(failures === 0 ? "\nAll tests passed." : `\n${failures} test(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
