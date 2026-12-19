#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{map, token::StellarAssetClient, token::TokenClient};

const T0: u64 = 1_797_000_000;

struct Setup<'a> {
    env: Env,
    leash: LeashClient<'a>,
    token: TokenClient<'a>,
    owner: Address,
    agent: Address,
    api: Address,
    gpu: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let owner = Address::generate(&env);
    let agent = Address::generate(&env);
    let api = Address::generate(&env);
    let gpu = Address::generate(&env);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token = TokenClient::new(&env, &sac.address());
    StellarAssetClient::new(&env, &sac.address()).mint(&owner, &1_000);
    let id = env.register(Leash, ());
    let leash = LeashClient::new(&env, &id);
    leash.init(&owner);
    token.approve(&owner, &id, &500, &(env.ledger().sequence() + 10_000));
    let grant = Grant {
        token: sac.address(),
        daily_budget: 100,
        expires_at: T0 + 7 * DAY_SECONDS,
        merchants: map![
            &env,
            (api.clone(), MerchantRule { per_payment: 10, per_day: 40 }),
            (gpu.clone(), MerchantRule { per_payment: 60, per_day: 80 })
        ],
        revoked: false,
    };
    leash.grant(&agent, &grant);
    Setup { env, leash, token, owner, agent, api, gpu }
}

#[test]
fn pays_inside_limits_and_moves_funds() {
    let s = setup();
    assert_eq!(s.leash.pay(&s.agent, &s.api, &5), 95);
    assert_eq!(s.token.balance(&s.api), 5);
    assert_eq!(s.token.balance(&s.owner), 995);
    assert_eq!(s.leash.usage_of(&s.agent).spent_today, 5);
}

#[test]
fn refuses_with_typed_errors() {
    let s = setup();
    let stranger = Address::generate(&s.env);
    assert_eq!(s.leash.try_pay(&s.agent, &stranger, &1), Err(Ok(LeashError::MerchantNotAllowed)));
    assert_eq!(s.leash.try_pay(&s.agent, &s.api, &11), Err(Ok(LeashError::OverPerPaymentCap)));
    assert_eq!(s.leash.try_pay(&s.agent, &s.api, &0), Err(Ok(LeashError::NonPositiveAmount)));
    assert_eq!(s.leash.try_pay(&stranger, &s.api, &1), Err(Ok(LeashError::NoGrant)));
    assert_eq!(s.token.balance(&s.owner), 1_000);
}

#[test]
fn merchant_daily_cap_and_overall_budget() {
    let s = setup();
    for _ in 0..4 {
        s.leash.pay(&s.agent, &s.api, &10);
    }
    assert_eq!(s.leash.try_pay(&s.agent, &s.api, &1), Err(Ok(LeashError::OverMerchantDailyCap)));
    s.leash.pay(&s.agent, &s.gpu, &60);
    assert_eq!(s.leash.try_check(&s.agent, &s.gpu, &1), Err(Ok(LeashError::OverDailyBudget)));
}

#[test]
fn resets_next_day_and_expires() {
    let s = setup();
    s.leash.pay(&s.agent, &s.gpu, &60);
    s.leash.pay(&s.agent, &s.gpu, &20);
    assert!(s.leash.try_pay(&s.agent, &s.gpu, &1).is_err());
    s.env.ledger().set_timestamp(T0 + DAY_SECONDS);
    assert_eq!(s.leash.pay(&s.agent, &s.gpu, &60), 40);
    s.env.ledger().set_timestamp(T0 + 8 * DAY_SECONDS);
    assert_eq!(s.leash.try_pay(&s.agent, &s.gpu, &1), Err(Ok(LeashError::Expired)));
}

#[test]
fn revoke_stops_the_agent() {
    let s = setup();
    s.leash.revoke(&s.agent);
    assert_eq!(s.leash.try_pay(&s.agent, &s.api, &1), Err(Ok(LeashError::Revoked)));
}

#[test]
fn init_only_once() {
    let s = setup();
    assert_eq!(s.leash.try_init(&s.owner), Err(Ok(LeashError::AlreadyInitialized)));
}

#[test]
fn check_is_a_dry_run() {
    let s = setup();
    assert_eq!(s.leash.check(&s.agent, &s.api, &10), 90);
    assert_eq!(s.leash.usage_of(&s.agent).spent_today, 0);
    assert_eq!(s.token.balance(&s.api), 0);
    assert_eq!(s.token.balance(&s.owner), 1_000);
}

#[test]
fn exact_caps_are_allowed_and_one_more_is_refused() {
    let s = setup();
    assert_eq!(s.leash.pay(&s.agent, &s.gpu, &60), 40);
    assert_eq!(s.leash.pay(&s.agent, &s.gpu, &20), 20);
    assert_eq!(s.leash.try_pay(&s.agent, &s.gpu, &1), Err(Ok(LeashError::OverMerchantDailyCap)));
    assert_eq!(s.leash.pay(&s.agent, &s.api, &10), 10);
    assert_eq!(s.leash.pay(&s.agent, &s.api, &10), 0);
    assert_eq!(s.leash.try_check(&s.agent, &s.api, &1), Err(Ok(LeashError::OverDailyBudget)));
    assert_eq!(s.token.balance(&s.owner), 900);
}

#[test]
fn negative_amount_and_expiry_boundary() {
    let s = setup();
    assert_eq!(s.leash.try_pay(&s.agent, &s.api, &-5), Err(Ok(LeashError::NonPositiveAmount)));
    s.env.ledger().set_timestamp(T0 + 7 * DAY_SECONDS - 1);
    assert!(s.leash.try_check(&s.agent, &s.api, &1).is_ok());
    s.env.ledger().set_timestamp(T0 + 7 * DAY_SECONDS);
    assert_eq!(s.leash.try_check(&s.agent, &s.api, &1), Err(Ok(LeashError::Expired)));
}

#[test]
fn revoke_unknown_agent_is_typed_and_revoked_grant_is_visible() {
    let s = setup();
    let stranger = Address::generate(&s.env);
    assert_eq!(s.leash.try_revoke(&stranger), Err(Ok(LeashError::NoGrant)));
    s.leash.revoke(&s.agent);
    assert!(s.leash.grant_of(&s.agent).unwrap().revoked);
    assert_eq!(s.leash.try_check(&s.agent, &s.api, &1), Err(Ok(LeashError::Revoked)));
}

