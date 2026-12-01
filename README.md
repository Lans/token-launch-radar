[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Lans/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Lans/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

A pre-token DeFi protocol valuation model and ranking system.

## Methodology

### 1. Regression Model
The model fits the log of market capitalization against the log of Total Value Locked (TVL) using live protocols from the snapshot.
- **Formula**: `ln(mcap) = 4.4193 + 0.6684 * ln(tvl)`
- **Validation**:
  - R-squared: 0.351
  - Leave-one-out R-squared: 0.333
  - Residual Standard Deviation: 1.742

### 2. Valuation Factors
For pre-token protocols, the implied valuation is calculated as:
`Valuation = Estimate * Growth * Maturity`
- **Estimate**: Calculated using the regression formula.
- **Growth**: `1 + 0.5 * 7d_change`, clamped between 0.4 (-60%) and 2.2 (+120%).
- **Maturity**: `0.6 + 0.4 * age_in_days / 1095`, capped at 1.0.

### 3. Exclusions
Protocols meeting any of the following criteria are excluded from the main ranking:
- Categories: Bridges, Liquid Staking, Restaking, CEX.
- Names containing "wrapped" or "staked".
- Versioned pools (e.g., " V2", " V3").
- Names with an exchange prefix (e.g., "Uniswap ", "SushiSwap ").

### 4. Ranking and Tiers
Protocols are ranked by implied valuation.
- **FARM**: TVL >= $50M
- **MARGINAL**: $10M <= TVL < $50M
- **WATCH**: TVL < $10M

## Files
- `main.ts`: Main script to process data and generate outputs.
- `out/board.json`: Full data used by the dashboard.
- `out/dossier.json`: Ranking and airdrop plans.
- `out/dashboard/index.html`: Fully offline dashboard.
- `screenshots/`: Visual captures of the dashboard.
