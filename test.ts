// Scoring tests. Run: npm test
export {};
declare function require(path: string): any;
declare const process: { exitCode: number };

const rook: {
  scoreHand: typeof scoreHand;
  scoreGame: typeof scoreGame;
  toggleMark: typeof toggleMark;
  isValidBid: typeof isValidBid;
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
  hand("175", D, B, "--"),
  hand("400", D, K, "25"),
  hand("180", V, D, "20"),
  hand("180", D, V, "--"),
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
check("-- gives team 200", rook.scoreHand(hand("150", J, B, "--"))?.deltas, [200, 0, 200, 0, 0]);
check("0 also gives team 200", rook.scoreHand(hand("150", J, B, "0"))?.deltas, [200, 0, 200, 0, 0]);
check("em dash works like --", rook.scoreHand(hand("150", J, B, "—"))?.deltas, [200, 0, 200, 0, 0]);
check("400 with -- scores 400", rook.scoreHand(hand("400", J, B, "--"))?.deltas, [400, 0, 400, 0, 0]);
check("400 with 0 loses", rook.scoreHand(hand("400", J, B, "0"))?.deltas, [-400, 0, -400, 0, 0]);
check("400 with 5 loses", rook.scoreHand(hand("400", J, B, "5"))?.deltas, [-400, 5, -400, 5, 5]);

// ---- going alone (partner = bidder) ----
check("alone makes bid", rook.scoreHand(hand("150", J, J, "50"))?.deltas, [150, 50, 50, 50, 50]);
check("alone misses bid", rook.scoreHand(hand("180", J, J, "50"))?.deltas, [-180, 50, 50, 50, 50]);
check("alone makes 400", rook.scoreHand(hand("400", J, J, "--"))?.deltas, [400, 0, 0, 0, 0]);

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
check("bid 300 not allowed", rook.scoreHand(hand("300", J, B, "--")), null);
check("bids 100, 200, 400 allowed", ["100", "200", "400"].map(rook.isValidBid), [true, true, true]);
check("unfinished hand keeps totals", rook.scoreGame([hand("180", J, B, "20"), hand("", -1, -1, "")]).totals[1], [180, 20, 180, 20, 20]);

// ---- winning ----
const lead = [hand("150", J, V, "--"), hand("150", J, B, "--"), hand("150", B, K, "--")];
// totals now: J 400, V 200, B 400, D 0, K 200
const bidderWins = rook.scoreGame([...lead, hand("150", B, J, "--")]); // J 600, B 600
check("bidder wins on tie", bidderWins.winners[3], B);

const notBidder = rook.scoreGame([...lead, hand("185", D, K, "120")]);
// D/K set: J 520, V 320, B 520 -> bidder D not out -> highest (first of tie)
check("bidder set, highest wins", notBidder.winners[3], J);

const clearHigh = rook.scoreGame([hand("150", J, V, "--"), hand("150", J, B, "--"), hand("185", D, K, "120")]);
// J 520, V 320, B 320 -> J only one over 500
check("non-bidder over 500 wins", clearHigh.winners[2], J);

const notYet = rook.scoreGame([hand("150", J, B, "--"), hand("150", J, B, "--")]);
check("no one at 500 yet", notYet.winners, [-1, -1]);
check("game still going: current totals", notYet.current, [400, 0, 400, 0, 0]);

// ---- fresh game after a win ----
const twoGames = rook.scoreGame([...lead, hand("150", J, B, "--"), hand("150", B, V, "20")]);
check("J wins at hand 4", twoGames.winners, [-1, -1, -1, J, -1]);
check("hand after win starts at 0", twoGames.totals[4], [20, 180, 180, 20, 20]);
check("hand numbers restart", twoGames.handNumbers, [1, 2, 3, 4, 1]);
check("current = new game", twoGames.current, [20, 180, 180, 20, 20]);
check("right after a win, current is 0", bidderWins.current, [0, 0, 0, 0, 0]);

console.log(failures === 0 ? "\nAll tests passed." : `\n${failures} test(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
