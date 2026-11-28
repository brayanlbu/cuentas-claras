//! Cuentas Claras: transparent HOA finances on Solana.
//!
//! The building's money lives in two vaults (token accounts owned by the
//! Community PDA). The admin can only move funds through these instructions,
//! which enforce budget caps, a petty cash limit and resident votes, and
//! always pay the vendor's token account directly.
pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym");

#[program]
pub mod cuentas_claras {
    use super::*;

    pub fn create_community(
        ctx: Context<CreateCommunity>,
        name: String,
        quorum_bps: u16,
        reserve_bps: u16,
        petty_cash_cap: u64,
    ) -> Result<()> {
        instructions::create_community::handler(ctx, name, quorum_bps, reserve_bps, petty_cash_cap)
    }

    pub fn add_unit(ctx: Context<AddUnit>, label: String, owner: Pubkey, aliquot_bps: u16) -> Result<()> {
        instructions::add_unit::handler(ctx, label, owner, aliquot_bps)
    }

    pub fn set_budget_category(ctx: Context<SetBudgetCategory>, name: String, monthly_cap: u64) -> Result<()> {
        instructions::set_budget_category::handler(ctx, name, monthly_cap)
    }

    pub fn pay_fee(ctx: Context<PayFee>) -> Result<()> {
        instructions::pay_fee::handler(ctx)
    }

    pub fn spend_from_budget(
        ctx: Context<SpendFromBudget>,
        amount: u64,
        description: String,
        receipt_uri: String,
    ) -> Result<()> {
        instructions::spend_from_budget::handler(ctx, amount, description, receipt_uri)
    }

    pub fn spend_petty_cash(
        ctx: Context<SpendPettyCash>,
        amount: u64,
        description: String,
        receipt_uri: String,
    ) -> Result<()> {
        instructions::spend_petty_cash::handler(ctx, amount, description, receipt_uri)
    }

    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        description: String,
        amount: u64,
        vendor: Pubkey,
        quote_uri: String,
        deadline: i64,
        source: VaultSource,
    ) -> Result<()> {
        instructions::create_proposal::handler(ctx, description, amount, vendor, quote_uri, deadline, source)
    }

    pub fn vote(ctx: Context<Vote>, approve: bool) -> Result<()> {
        instructions::vote::handler(ctx, approve)
    }

    pub fn execute_proposal(ctx: Context<ExecuteProposal>) -> Result<()> {
        instructions::execute_proposal::handler(ctx)
    }

    pub fn advance_period(ctx: Context<AdvancePeriod>) -> Result<()> {
        instructions::advance_period::handler(ctx)
    }

    /// Budget changes after setup must be voted: set a category cap
    /// (creating it if new) or, with `is_petty_cash`, the petty cash cap.
    pub fn create_budget_proposal(
        ctx: Context<CreateBudgetProposal>,
        category_name: String,
        is_petty_cash: bool,
        new_cap: u64,
        deadline: i64,
    ) -> Result<()> {
        instructions::budget_proposal::create_handler(ctx, category_name, is_petty_cash, new_cap, deadline)
    }

    pub fn vote_budget(ctx: Context<VoteBudget>, approve: bool) -> Result<()> {
        instructions::budget_proposal::vote_handler(ctx, approve)
    }

    pub fn execute_budget_proposal(ctx: Context<ExecuteBudgetProposal>) -> Result<()> {
        instructions::budget_proposal::execute_handler(ctx)
    }

    pub fn execute_petty_cash_proposal(ctx: Context<ExecutePettyCashProposal>) -> Result<()> {
        instructions::budget_proposal::execute_petty_cash_handler(ctx)
    }

    /// Refunds a vote's rent deposit to the unit owner once the proposal is
    /// executed or voting has ended. Callable by anyone.
    pub fn close_vote_record(ctx: Context<CloseVoteRecord>) -> Result<()> {
        instructions::close_vote_record::handler(ctx)
    }
}
