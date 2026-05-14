"""
Q-learning agent for optimal liquidity management.

Learns a policy that keeps a lending market in the healthy utilization band
(60–88%) while maintaining competitive supply APY and minimising idle capital.

Design decisions:
  - Tabular Q-learning: interpretable, trains in milliseconds, no extra deps.
  - State space is discretised into 45 cells (5 util × 3 apy-gap × 3 idle).
  - 7 discrete actions: deposit or withdraw in 3 sizes, or hold.
  - Trained on a synthetic environment that mirrors the proportional-scaling
    APY model used in simulation_engine.py, with stochastic borrow demand
    (±2% Gaussian per step) to force the agent to generalise.
  - Scales to any market size because all quantities are normalised
    to supplied = 1.0 during training.

The singleton is trained once on first access and cached in-process.
"""

from __future__ import annotations

import logging
import random
from dataclasses import dataclass

import numpy as np

from data_fetcher import MarketData
from rate_model import compute_borrow_apy, compute_supply_apy

logger = logging.getLogger(__name__)

# ── Action space ──────────────────────────────────────────────────────────────

ACTIONS: list[str] = [
    "large_deposit",    # +20% of current supply
    "medium_deposit",   # +10%
    "small_deposit",    # + 5%
    "hold",
    "small_withdraw",   # - 5% (capped at idle)
    "medium_withdraw",  # -10% (capped)
    "large_withdraw",   # -20% (capped)
]

ACTION_SIZES: list[float] = [0.20, 0.10, 0.05, 0.0, -0.05, -0.10, -0.20]

ACTION_LABELS: dict[str, str] = {
    "large_deposit":   "Deposit +20%",
    "medium_deposit":  "Deposit +10%",
    "small_deposit":   "Deposit +5%",
    "hold":            "Hold",
    "small_withdraw":  "Withdraw 5%",
    "medium_withdraw": "Withdraw 10%",
    "large_withdraw":  "Withdraw 20%",
}

N_ACTIONS = len(ACTIONS)


# ── State discretisation ──────────────────────────────────────────────────────

def discretize(util: float, apy_gap: float, idle_ratio: float) -> tuple[int, int, int]:
    """
    Map continuous market state to a discrete (util_bucket, gap_bucket, idle_bucket).

    Utilization buckets (5):
      0 = very low  < 35%
      1 = low       35–60%
      2 = target    60–85%
      3 = high      85–92%
      4 = critical  > 92%

    APY-vs-competitor buckets (3):
      0 = below competitor by > 0.5pp
      1 = within ± 0.5pp
      2 = above competitor by > 0.5pp

    Idle-ratio buckets (3):
      0 = low    < 15%
      1 = medium 15–30%
      2 = high   > 30%
    """
    u = 0 if util < 0.35 else 1 if util < 0.60 else 2 if util < 0.85 else 3 if util < 0.92 else 4
    g = 0 if apy_gap < -0.005 else 2 if apy_gap > 0.005 else 1
    i = 0 if idle_ratio < 0.15 else 1 if idle_ratio < 0.30 else 2
    return (u, g, i)


# ── Reward function ───────────────────────────────────────────────────────────

def reward(util: float, apy_gap: float, idle_ratio: float) -> float:
    """
    Reward signal for the agent.
    Maximising this pushes the market toward:
      - utilization in 60–88%
      - supply APY at or above competitor
      - idle capital below 30%
    """
    r = 0.0

    # Utilization component
    if 0.60 <= util <= 0.88:
        r += 1.5
    elif 0.88 < util <= 0.92:
        r -= 0.5
    elif 0.92 < util <= 0.96:
        r -= 1.5
    elif util > 0.96:
        r -= 3.0
    elif 0.35 <= util < 0.60:
        r -= 0.5
    else:
        r -= 1.5   # < 35%

    # APY vs competitor
    if apy_gap > 0.005:
        r += 0.5
    elif apy_gap < -0.010:
        r -= 1.0
    elif apy_gap < -0.005:
        r -= 0.5

    # Idle capital penalty
    if idle_ratio > 0.50:
        r -= 1.0
    elif idle_ratio > 0.30:
        r -= 0.5

    return r


# ── Single environment step ───────────────────────────────────────────────────

def env_step(
    supplied: float,
    borrowed: float,
    supply_apy: float,
    borrow_apy: float,
    action_idx: int,
    loan_asset: str = "USDC",
    demand_noise: float = 0.02,
    rng: random.Random | None = None,
) -> tuple[float, float, float, float, float, float]:
    """
    Apply a liquidity action then evolve stochastic borrower demand.

    Returns:
        (supplied_new, borrowed_new, util_new,
         supply_apy_new, borrow_apy_new, idle_ratio_new)
    """
    if rng is None:
        rng = random

    size = ACTION_SIZES[action_idx]
    idle = max(0.0, supplied - borrowed)

    if size >= 0:
        supplied_new = supplied * (1 + size)
    else:
        withdraw = min(abs(size) * supplied, idle)
        supplied_new = max(borrowed * 1.001, supplied - withdraw)  # never below borrowed

    # Stochastic borrow demand: small Gaussian + slight upward drift (0.5%)
    noise = rng.gauss(0.005, demand_noise)
    borrowed_new = max(0.0, min(borrowed * (1 + noise), supplied_new * 0.995))

    util_new = min(borrowed_new / supplied_new, 1.0) if supplied_new > 0 else 0.0
    util_old = min(borrowed / supplied, 1.0) if supplied > 0 else 0.0

    # Proportional-scaling APY projection (same method as simulation_engine.py)
    m_s_old = compute_supply_apy(util_old, loan_asset)
    m_s_new = compute_supply_apy(util_new, loan_asset)
    m_b_old = compute_borrow_apy(util_old, loan_asset)
    m_b_new = compute_borrow_apy(util_new, loan_asset)

    s_scale = (supply_apy / m_s_old) if m_s_old > 0 else 1.0
    b_scale = (borrow_apy / m_b_old) if m_b_old > 0 else 1.0

    supply_apy_new = max(0.0, supply_apy + (m_s_new - m_s_old) * s_scale)
    borrow_apy_new = max(0.0, borrow_apy + (m_b_new - m_b_old) * b_scale)

    idle_ratio_new = (supplied_new - borrowed_new) / supplied_new if supplied_new > 0 else 0.0

    return supplied_new, borrowed_new, util_new, supply_apy_new, borrow_apy_new, idle_ratio_new


# ── Q-learning agent ──────────────────────────────────────────────────────────

class QLearningAgent:
    """
    Tabular Q-learning agent.
    Q-table maps discrete states to arrays of per-action values.
    """

    def __init__(
        self,
        alpha: float = 0.12,
        gamma: float = 0.95,
        epsilon_start: float = 1.0,
        epsilon_end: float = 0.05,
        epsilon_decay: float = 0.9975,
    ):
        self.alpha = alpha
        self.gamma = gamma
        self.epsilon = epsilon_start
        self.epsilon_end = epsilon_end
        self.epsilon_decay = epsilon_decay
        self.q_table: dict[tuple, list[float]] = {}

    def _q(self, state: tuple) -> list[float]:
        if state not in self.q_table:
            self.q_table[state] = [0.0] * N_ACTIONS
        return self.q_table[state]

    def act(self, state: tuple, epsilon: float | None = None) -> int:
        eps = epsilon if epsilon is not None else self.epsilon
        if random.random() < eps:
            return random.randrange(N_ACTIONS)
        return int(np.argmax(self._q(state)))

    def update(self, s: tuple, a: int, r: float, s_next: tuple) -> None:
        q = self._q(s)
        q_next = self._q(s_next)
        q[a] += self.alpha * (r + self.gamma * max(q_next) - q[a])

    # ── Training ──────────────────────────────────────────────────────────────

    def train(self, n_episodes: int = 8000, steps: int = 15) -> None:
        """
        Train on synthetic market dynamics.

        Starting states are drawn from a systematic grid covering the full
        utilization range so the policy generalises to all operating conditions.
        Each episode introduces small random perturbations to avoid overfitting
        to a narrow set of states.
        """
        rng = random.Random(42)  # reproducible

        # Grid of training starting conditions
        grid: list[tuple[float, float]] = []
        for util in [0.25, 0.40, 0.55, 0.65, 0.72, 0.78, 0.82, 0.87, 0.91, 0.95, 0.98]:
            for comp in [0.030, 0.045, 0.060]:
                grid.append((util, comp))

        for ep in range(n_episodes):
            util_0, comp_apy = rng.choice(grid)
            util_0 = min(0.99, max(0.01, util_0 + rng.gauss(0, 0.04)))

            # Normalise to supplied=1.0 for scale-independence
            supplied = 1.0
            borrowed = supplied * util_0
            supply_apy = compute_supply_apy(util_0, "USDC")
            borrow_apy = compute_borrow_apy(util_0, "USDC")

            idle_ratio = (supplied - borrowed) / supplied
            state = discretize(util_0, supply_apy - comp_apy, idle_ratio)

            for _ in range(steps):
                action = self.act(state)
                supplied, borrowed, util_n, supply_apy, borrow_apy, idle_n = env_step(
                    supplied, borrowed, supply_apy, borrow_apy, action,
                    demand_noise=0.02, rng=rng,
                )
                apy_gap = supply_apy - comp_apy
                r = reward(util_n, apy_gap, idle_n)
                next_state = discretize(util_n, apy_gap, idle_n)
                self.update(state, action, r, next_state)
                state = next_state

            self.epsilon = max(self.epsilon_end, self.epsilon * self.epsilon_decay)

        logger.info("Q-table size: %d states after %d episodes", len(self.q_table), n_episodes)

    # ── Inference ─────────────────────────────────────────────────────────────

    def recommend(
        self,
        util: float,
        supply_apy: float,
        competitor_apy: float,
        idle_ratio: float,
    ) -> dict:
        """Return the recommended action and all Q-values for the given state."""
        apy_gap = supply_apy - competitor_apy
        state = discretize(util, apy_gap, idle_ratio)
        q = self._q(state)

        best = int(np.argmax(q))
        q_min, q_max = min(q), max(q)
        q_range = (q_max - q_min) or 1.0
        q_norm = [(v - q_min) / q_range for v in q]

        sorted_q = sorted(q, reverse=True)
        confidence = round((sorted_q[0] - sorted_q[1]) / q_range, 3) if len(sorted_q) > 1 else 1.0

        return {
            "recommended_action": ACTIONS[best],
            "recommended_label": ACTION_LABELS[ACTIONS[best]],
            "action_index": best,
            "confidence": confidence,
            "state": {"util_bucket": state[0], "apy_gap_bucket": state[1], "idle_bucket": state[2]},
            "q_values": [
                {
                    "action": ACTIONS[i],
                    "label": ACTION_LABELS[ACTIONS[i]],
                    "q_raw": round(q[i], 4),
                    "q_norm": round(q_norm[i], 3),
                    "is_best": i == best,
                }
                for i in range(N_ACTIONS)
            ],
        }


# ── Episode simulation ────────────────────────────────────────────────────────

@dataclass
class EpisodeStep:
    step: int
    action: str
    action_label: str
    supplied: float
    borrowed: float
    utilization: float
    supply_apy: float
    borrow_apy: float
    idle_ratio: float
    reward: float

    def to_dict(self) -> dict:
        return {
            "step": self.step,
            "action": self.action,
            "action_label": self.action_label,
            "supplied": round(self.supplied, 2),
            "borrowed": round(self.borrowed, 2),
            "utilization": round(self.utilization, 4),
            "supply_apy": round(self.supply_apy, 4),
            "borrow_apy": round(self.borrow_apy, 4),
            "idle_ratio": round(self.idle_ratio, 4),
            "reward": round(self.reward, 3),
        }


def run_episode(
    market: MarketData,
    n_steps: int = 10,
    seed: int = 42,
) -> list[EpisodeStep]:
    """
    Run a greedy episode (ε=0) from the current market state.

    At each step the agent picks its best action, the market evolves with
    light stochastic demand noise, and the resulting state is recorded.
    This shows how the policy would manage the market over a short horizon.
    """
    agent = get_agent()
    rng = random.Random(seed)

    supplied = market.total_supplied
    borrowed = market.total_borrowed
    supply_apy = market.supply_apy
    borrow_apy = market.borrow_apy
    comp_apy = market.competitor_supply_apy
    asset = market.loan_asset

    history: list[EpisodeStep] = []

    for step in range(1, n_steps + 1):
        util = min(borrowed / supplied, 1.0) if supplied > 0 else 0.0
        idle_ratio = (supplied - borrowed) / supplied if supplied > 0 else 0.0
        apy_gap = supply_apy - comp_apy
        state = discretize(util, apy_gap, idle_ratio)

        action_idx = agent.act(state, epsilon=0.0)
        action_name = ACTIONS[action_idx]

        supplied, borrowed, util_new, supply_apy, borrow_apy, idle_new = env_step(
            supplied, borrowed, supply_apy, borrow_apy, action_idx, asset,
            demand_noise=0.015, rng=rng,
        )

        r = reward(util_new, supply_apy - comp_apy, idle_new)

        history.append(EpisodeStep(
            step=step,
            action=action_name,
            action_label=ACTION_LABELS[action_name],
            supplied=supplied,
            borrowed=borrowed,
            utilization=util_new,
            supply_apy=supply_apy,
            borrow_apy=borrow_apy,
            idle_ratio=idle_new,
            reward=r,
        ))

    return history


# ── Singleton ─────────────────────────────────────────────────────────────────

_agent: QLearningAgent | None = None


def get_agent() -> QLearningAgent:
    global _agent
    if _agent is None:
        logger.info("Training RL agent (8 000 episodes)…")
        _agent = QLearningAgent()
        _agent.train()
        logger.info("RL agent ready.")
    return _agent
