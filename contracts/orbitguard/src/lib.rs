#![no_std]
//! OrbitGuard: spending policies for AI agents on Stellar (testnet).
//!
//! The owner approves this contract to move a token on their behalf (SEP-41 `approve`), then grants an agent a
//! scoped allowance: an allow-list of payees with per-payment and per-day caps, an overall daily budget and an
//! expiry. The agent calls `pay`; the contract checks the policy and, only if every rule passes, moves the funds
//! from the owner to the payee with `transfer_from`. Every refusal is a typed error and every payment an event,
//! so a dashboard can show exactly what the agent tried and why it was or was not allowed.
//! The rules mirror `policy/src/policy.ts` (same reasons, same UTC-day windows).

use soroban_sdk::{contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, Map};

pub const DAY_SECONDS: u64 = 86_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum OrbitGuardError {
    AlreadyInitialized = 1,
    NoGrant = 2,
    Revoked = 3,
    Expired = 4,
    MerchantNotAllowed = 5,
    OverPerPaymentCap = 6,
    OverMerchantDailyCap = 7,
    OverDailyBudget = 8,
    NonPositiveAmount = 9,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantRule {
    pub per_payment: i128,
    pub per_day: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Grant {
    pub token: Address,
    pub daily_budget: i128,
    pub expires_at: u64,
    pub merchants: Map<Address, MerchantRule>,
    pub revoked: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Usage {
    pub day_start: u64,
    pub spent_today: i128,
    pub per_merchant: Map<Address, i128>,
}

#[contracttype]
enum Key {
    Owner,
    Grant(Address),
    Usage(Address),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Paid {
    #[topic]
    pub agent: Address,
    #[topic]
    pub merchant: Address,
    pub amount: i128,
    pub remaining_today: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Granted {
    #[topic]
    pub agent: Address,
    pub daily_budget: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RevokedEvt {
    #[topic]
    pub agent: Address,
}

fn day_start(now: u64) -> u64 {
    now - now % DAY_SECONDS
}

#[contract]
pub struct OrbitGuard;

#[contractimpl]
impl OrbitGuard {
    /// One-time setup: the account whose funds the agents may spend.
    pub fn init(env: Env, owner: Address) -> Result<(), OrbitGuardError> {
        if env.storage().instance().has(&Key::Owner) {
            return Err(OrbitGuardError::AlreadyInitialized);
        }
        owner.require_auth();
        env.storage().instance().set(&Key::Owner, &owner);
        Ok(())
    }

    pub fn owner(env: Env) -> Address {
        env.storage().instance().get(&Key::Owner).unwrap()
    }

    /// Owner grants (or replaces) an agent's policy. Usage counters are kept, so re-granting does not reset limits.
    pub fn grant(env: Env, agent: Address, grant: Grant) {
        Self::owner(env.clone()).require_auth();
        env.storage().persistent().set(&Key::Grant(agent.clone()), &grant);
        Granted { agent, daily_budget: grant.daily_budget, expires_at: grant.expires_at }.publish(&env);
    }

    /// Owner kills an agent's grant immediately.
    pub fn revoke(env: Env, agent: Address) -> Result<(), OrbitGuardError> {
        Self::owner(env.clone()).require_auth();
        let key = Key::Grant(agent.clone());
        let mut g: Grant = env.storage().persistent().get(&key).ok_or(OrbitGuardError::NoGrant)?;
        g.revoked = true;
        env.storage().persistent().set(&key, &g);
        RevokedEvt { agent }.publish(&env);
        Ok(())
    }

    pub fn grant_of(env: Env, agent: Address) -> Option<Grant> {
        env.storage().persistent().get(&Key::Grant(agent))
    }

    pub fn usage_of(env: Env, agent: Address) -> Usage {
        let now = env.ledger().timestamp();
        Self::current_usage(&env, &agent, now)
    }

    /// Read-only dry run: would this payment be allowed right now? Returns remaining daily budget after it.
    pub fn check(env: Env, agent: Address, merchant: Address, amount: i128) -> Result<i128, OrbitGuardError> {
        let now = env.ledger().timestamp();
        let (_, _, remaining) = Self::evaluate(&env, &agent, &merchant, amount, now)?;
        Ok(remaining)
    }

    /// The agent pays a merchant out of the owner's funds, only if the policy allows it.
    pub fn pay(env: Env, agent: Address, merchant: Address, amount: i128) -> Result<i128, OrbitGuardError> {
        agent.require_auth();
        let now = env.ledger().timestamp();
        let (grant, mut usage, remaining) = Self::evaluate(&env, &agent, &merchant, amount, now)?;
        usage.spent_today += amount;
        let prev = usage.per_merchant.get(merchant.clone()).unwrap_or(0);
        usage.per_merchant.set(merchant.clone(), prev + amount);
        env.storage().persistent().set(&Key::Usage(agent.clone()), &usage);
        let owner = Self::owner(env.clone());
        token::Client::new(&env, &grant.token).transfer_from(&env.current_contract_address(), &owner, &merchant, &amount);
        Paid { agent, merchant, amount, remaining_today: remaining }.publish(&env);
        Ok(remaining)
    }
}

impl OrbitGuard {
    fn current_usage(env: &Env, agent: &Address, now: u64) -> Usage {
        let fresh = Usage { day_start: day_start(now), spent_today: 0, per_merchant: Map::new(env) };
        match env.storage().persistent().get::<_, Usage>(&Key::Usage(agent.clone())) {
            Some(u) if u.day_start == day_start(now) => u,
            _ => fresh,
        }
    }

    fn evaluate(env: &Env, agent: &Address, merchant: &Address, amount: i128, now: u64) -> Result<(Grant, Usage, i128), OrbitGuardError> {
        if amount <= 0 {
            return Err(OrbitGuardError::NonPositiveAmount);
        }
        let grant: Grant = env.storage().persistent().get(&Key::Grant(agent.clone())).ok_or(OrbitGuardError::NoGrant)?;
        if grant.revoked {
            return Err(OrbitGuardError::Revoked);
        }
        if now >= grant.expires_at {
            return Err(OrbitGuardError::Expired);
        }
        let rule = grant.merchants.get(merchant.clone()).ok_or(OrbitGuardError::MerchantNotAllowed)?;
        if amount > rule.per_payment {
            return Err(OrbitGuardError::OverPerPaymentCap);
        }
        let usage = Self::current_usage(env, agent, now);
        let merchant_today = usage.per_merchant.get(merchant.clone()).unwrap_or(0);
        if merchant_today + amount > rule.per_day {
            return Err(OrbitGuardError::OverMerchantDailyCap);
        }
        if usage.spent_today + amount > grant.daily_budget {
            return Err(OrbitGuardError::OverDailyBudget);
        }
        let remaining = grant.daily_budget - usage.spent_today - amount;
        Ok((grant, usage, remaining))
    }
}

#[cfg(test)]
mod test;
