# Adaptive Lending Market Simulator

A practical scenario-analysis tool that models how capital flows affect interest rates and utilization in on-chain lending markets.

Built as a full-stack application: Python FastAPI backend with a Next.js / TypeScript / Recharts frontend.

---

## What this is

Lending markets set interest rates algorithmically based on how much of the available capital is currently borrowed (utilization). When a large depositor adds or removes liquidity, utilization shifts, which shifts rates for everyone in the market — borrowers and lenders alike.

This tool lets you select a real market, simulate a deposit or withdrawal of any size, and immediately see the projected impact on utilization, lender APY, borrower APY, and idle capital. A rule-based engine then surfaces operational recommendations based on the result.

It is designed for internal analysis use, not as a customer-facing product.

---

## Problem

The specific problem this addresses: operators and allocators in lending markets often do not have a fast, interactive way to reason about the second-order effects of capital decisions before executing them.

Concretely:
- A large deposit can push utilization low enough that supply APY drops below the competitor average, causing lender outflows
- A large withdrawal can push utilization above 90%+, creating liquidity stress and driving borrower costs prohibitively high
- The relationship is nonlinear — the same-sized action has very different consequences at 50% vs 85% utilization

The goal of this tool is to make those dynamics visible and queryable in under 30 seconds.

---

## What I chose to build

I chose this problem because it has a real modelling core (the interest rate curve), real external data (Morpho's public API), and a meaningful UI challenge (communicating before/after comparisons clearly). It is non-trivial without being intractable.

**Key design choices:**

- **Kinked rate model, not a lookup table.** Rather than storing static rates, the simulator derives borrow and supply APY from utilization using a two-slope model parameterised by loan asset. This means the projections are internally coherent and extrapolate sensibly.
- **Supply-side simulation only.** Borrowed capital does not react instantly to small liquidity changes — borrowers are slower to adjust than depositors. Holding borrow fixed is the right simplification for short-horizon scenario analysis.
- **Live data with graceful fallback.** The backend tries to fetch current market state from Morpho's GraphQL API. If that fails for any reason, it transparently falls back to bundled sample data. The frontend labels which source is active.
- **Rule-based recommendations, not ML.** The recommendation engine is a set of explicit threshold rules. This was a deliberate choice: explainable, auditable, easy to modify, and appropriate for the amount of available data.
- **Split frontend/backend.** The rate model and simulation logic live in Python where they are easy to test and extend. The frontend is stateless and driven entirely by API responses.

---

## Success criteria

I defined success as: a financial analyst with no prior exposure to this codebase should be able to load the tool, select a market, run a simulation, and reach a defensible operational conclusion within five minutes — without reading any documentation.

More specifically:
1. The simulation produces directionally correct results — depositing should reduce utilization and compress APY; withdrawing should increase both
2. The rate curve is coherent — rates at 95% utilization should be materially higher than at 50%, at a plausible ratio
3. Recommendations are contextual, not just threshold alerts — the same utilization level generates different advice depending on competitor benchmarks and idle ratios
4. The UI presents before/after comparisons in a format that makes the delta immediately legible
5. The backend is structured so that swapping in a different rate model or data source requires touching one file

---

## Architecture

```
LendingSimulation/
├── backend/                       # Python · FastAPI
│   ├── main.py                    # Routes: GET /markets, POST /simulate
│   ├── data_fetcher.py            # Morpho GraphQL → MarketData; sample JSON fallback
│   ├── rate_model.py              # Kinked two-slope interest rate curve
│   ├── simulation_engine.py       # Applies action → SimulationResult dataclass
│   ├── recommendation_engine.py   # Rule-based alerts, sorted by severity
│   ├── data/sample_markets.json   # 7 markets, Ethereum + Base
│   └── requirements.txt
│
└── frontend/                      # Next.js 15 · TypeScript · Tailwind · Recharts
    └── src/
        ├── app/                   # layout.tsx + page.tsx
        ├── components/
        │   ├── dashboard/         # KpiCards · MarketCharts · ScenarioTable · RecommendationsPanel
        │   ├── layout/            # Header
        │   ├── common/            # LoadingState · EmptyState
        │   └── ui/                # shadcn-style primitive components
        ├── hooks/use-simulation.ts # State + API calls
        └── lib/                   # types.ts · utils.ts · api.ts
```

**Data flow:**

```
Morpho GraphQL API (or sample JSON)
  └─▶ data_fetcher.py → MarketData
        └─▶ GET /markets → frontend market selector

User selects market + action + amount
  └─▶ POST /simulate
        ├─▶ simulation_engine.py  → SimulationResult
        └─▶ recommendation_engine.py → [Recommendation]
              └─▶ KpiCards · MarketCharts · ScenarioTable · RecommendationsPanel
```

---

## Rate model

Borrow APY follows a kinked (two-slope) curve standard in lending protocol design:

```
if utilization ≤ kink:
    borrow_apy = base_rate + slope1 × (utilization / kink)
else:
    borrow_apy = base_rate + slope1 + slope2 × ((utilization − kink) / (1 − kink))

supply_apy = borrow_apy × utilization
```

The second term in the supply formula captures the core dynamic: lenders only earn on deployed capital, so at 50% utilization they earn roughly half of what borrowers pay. Parameters are set per loan asset (USDC, USDT, DAI, WETH use different slopes reflecting their typical market behaviour).

Default USDC: `base=0.5%`, `slope1=8%`, `slope2=75%`, `kink=85%`.

---

## Markets

The simulator tracks three live Ethereum mainnet markets on Morpho Blue:

| Market | Collateral | Utilization (live) | Supply APY |
|---|---|---|---|
| [mF-ONE / USDC](https://app.morpho.org/ethereum/market/0xef2c308b5abecf5c8750a1aa82b47c558005feb7a03f4f8e1ad682d71ac8d0ba/mf-one-usdc) | mF-ONE (tokenised money market fund) | ~77% | ~5.0% |
| [AA FalconX USDC / USDC](https://app.morpho.org/ethereum/market/0xe83d72fa5b00dcd46d9e0e860d95aa540d5ec106da5833108a9f826f21f36f52/aafalconxusdc-usdc) | AA FalconX USDC (yield-bearing stablecoin) | ~83% | ~4.4% |
| [wstETH / USDC](https://app.morpho.org/ethereum/market/0x7e585a933ffe8443c371b4f8cfeb4430f5f6a14c2f32a898c26662c67a1cb8b8/wsteth-usdc) | wstETH (staked ETH) | ~90% | ~4.0% |

These markets were chosen deliberately: they represent three different risk profiles and collateral types (RWA fund, institutional stablecoin, crypto-native LST), and their utilization levels span the pre-kink, mid-range, and near-stress zones of the rate curve — making simulation results meaningfully different across all three.

**Data source:** The backend queries `blue-api.morpho.org/graphql` using a `uniqueKey_in` filter targeting those three market IDs. If the API is unreachable, it falls back transparently to `backend/data/sample_markets.json`, which contains the same three markets with values snapshotted at build time. The frontend badge shows which source is active.

---

## Assumptions

| Assumption | Rationale |
|---|---|
| Borrowed stays constant during simulation | Borrowers adjust slower than depositors; short-horizon scenario |
| Withdrawal capped at idle liquidity | You cannot withdraw lent-out capital without borrower repayment |
| Rates derived from utilization only | No protocol rewards, governance multipliers, or fee tiers |
| Competitor APY is a static benchmark | Dynamic competitor tracking is out of scope |

---

## Limitations

This is a scenario-analysis tool. It models direction and magnitude of rate changes under simplified assumptions. It is not:
- A risk management system
- A price impact calculator (does not model slippage)
- A real-time monitor

Results should be treated as directional estimates, not financial projections.

---

## What would come next

If this were a production tool, the obvious extensions are:
- **Rate curve calibration** — fit the kink/slope parameters to observed historical rate/utilization data per market rather than using fixed defaults
- **Multi-market comparison** — show how the same action affects a portfolio of markets simultaneously
- **Time series view** — plot how utilization has evolved over 30/90 days alongside the current scenario
- **Alert thresholds** — let operators set custom notification rules rather than using hardcoded defaults
- **Authentication** — the current backend has no auth; adding it would be one route file change

---

## How to run

Requires Python 3.11+ and Node 18+.

**Backend**

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend** (separate terminal)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

The frontend proxies `/api/backend/*` → `http://localhost:8000` via `next.config.ts` rewrites — no CORS configuration needed in development.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, Recharts |
| Backend | Python 3.13, FastAPI, Uvicorn |
| Data | Morpho Blue GraphQL API (`blue-api.morpho.org/graphql`); bundled JSON fallback |
| UI components | shadcn/ui primitives (Radix UI) |
