# Rook Score

A score tracker for the card game Rook, styled like a yellow legal pad. Five players, or four in two teams; first to 500 wins.

## How to use

Open `index.html` in a browser and type the player names. For each hand:

1. Type the bid. Bids can be 100–200 in steps of 5, or 400.
2. Tap the bidder's cell to mark them ★, then tap the partner's cell to mark them ✱. Tapping the bidder again means they're going alone, and tapping once more clears the mark.
3. Type the opp points. Use `-` if the other players took no tricks.

Every score updates on its own, and you can edit any cell like a spreadsheet. When someone wins, a line is drawn under that hand and a fresh game starts below it. **Reset** clears the whole sheet.

## 4 players (2 teams)

Check **4 players (2 teams)** at the top. Each column is a team of 2 (players 1 & 2, players 3 & 4) that shares one score. You only mark the bidder: tap the team's cell to cycle ★ first player → ★ second player → clear, and the partner is always the other player in the column. Only the bidding team can go out, by making its bid, and the whole team wins (Big Winner counts the game for both players). The deal goes around the table (1 → 3 → 2 → 4). Switching modes clears the hands; names and the first dealer stay (unless it was player 5).

## Scoring

- **Bidding team makes the bid:** they get 200 − opp points. Making a 400 bid scores 400, but it only counts if the opp points are `-`.
- **Bidding team misses the bid:** they lose the bid.
- **Everyone else:** they get the opp points.
- **Winning:** the bidder wins if they reach 500. If they don't, the highest score at 500 or more wins.

## Development

```sh
npm run build   # compiles script.ts -> script.js
npm test        # builds and runs the scoring tests
```

## Deploying

GitHub Actions ([deploy.yml](.github/workflows/deploy.yml)) runs the tests on every pull request to `main`. Every commit or merge to `main` runs the tests, then deploys to Cloudflare if they pass.

The repo needs two Actions secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. To deploy by hand, run `npm run deploy`.
