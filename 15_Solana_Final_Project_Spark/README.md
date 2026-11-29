# Spark — Anti-Scam Milestone Crowdfunding on Solana

🌐 **Live Demo:** https://spark-crowdfund.vercel.app  
⛓️ **Solana Devnet Program ID:** [`DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F`](https://explorer.solana.com/address/DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F?cluster=devnet)

## Overview

**Spark** is a trustless, anti-scam crowdfunding protocol built on **Solana (Anchor)** and **React + TypeScript + Vite**.

Unlike traditional crowdfunding where a founder can withdraw 100% of raised funds upfront and disappear, Spark enforces **3-stage Milestone Escrow** with an on-chain **Mathematical Anti-Scam Analyzer** and **stake-weighted backer governance**:

1. **Mathematical Analyzer (`analyze_tranches`):**
   - Computes optimal 3-tranche distribution deterministically on-chain based on category startup capital, funding goal size (risk cap for large goals), and duration:
     - **Tranche 1 (Start Capital, 18%–35%):** unlocks automatically once `raised >= goal`.
     - **Tranche 2 (MVP / Progress Proof, 35%–40%):** locked until Proof of Work is verified.
     - **Tranche 3 (Final Delivery, 25%–42%):** locked until final deliverables are verified.
   - Calculates an **Anti-Scam Trust Score (0–100)** and review window (`2 / 5 / 10 min`).
2. **Proof of Work & Stake-Weighted Voting:**
   - Founder submits Proof of Work (`submit_milestone_proof(summary, proof_url)`).
   - Backers vote with weight proportional to their SOL contribution (`vote_milestone`):
     - **>50% SOL Approve:** tranche unlocks immediately.
     - **Review window expires without >50% veto:** optimistic unlock.
     - **>50% SOL Scam Veto (or creator ghosts past `milestone_deadline` via `freeze_campaign`):** campaign freezes permanently (`frozen = true`) and every backer reclaims their **proportional share of all remaining SOL in escrow** (`refund`) + receipt rent.
3. **All-or-Nothing Safety:**
   - If the funding goal is not reached by the deadline (or creator cancels before withdrawing), every backer reclaims **100% of their SOL** + PDA receipt rent.

## Project Structure

- `programs/spark/src/lib.rs` — Solana Anchor smart contract (Rust)
- `scripts/gen-idl.js` — Anchor 0.30 IDL generator
- `app/` — React + TypeScript + Vite frontend (EN / RU i18n, Solana Wallet Adapter, live Math Analyzer, Milestone Timeline & Anti-Fraud UI)
- `build.ps1` — Windows SBF build & Devnet deploy script
- `start-ui.ps1` / `run.bat` — One-click local frontend launch scripts

## Quick Start (Local)

```powershell
cd app
npm install
npm run dev
```

Open `http://localhost:5173`, switch Phantom/Solflare to **Solana Devnet**, and interact with the deployed program.
