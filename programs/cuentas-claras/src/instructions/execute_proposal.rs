use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::CuentasError, state::*, utils::*};

#[derive(Accounts)]
pub struct ExecuteProposal<'info> {
    /// Anyone can execute an approved proposal; they only pay the Expense rent.
    #[account(mut)]
    pub executor: Signer<'info>,
    #[account(mut, has_one = mint)]
    pub community: Account<'info, Community>,
    #[account(mut, constraint = proposal.community == community.key() @ CuentasError::Unauthorized)]
    pub proposal: Account<'info, Proposal>,
    pub mint: InterfaceAccount<'info, Mint>,
    /// Must be the vault chosen in the proposal (checked in the handler).
    #[account(mut)]
    pub source_vault: InterfaceAccount<'info, TokenAccount>,
    /// Must belong to the vendor the residents voted for.
    #[account(
        mut,
        token::mint = mint,
        constraint = vendor_token.owner == proposal.vendor @ CuentasError::InvalidVendor,
    )]
    pub vendor_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        init,
        payer = executor,
        space = 8 + Expense::INIT_SPACE,
        seeds = [EXPENSE_SEED, community.key().as_ref(), &community.expense_count.to_le_bytes()],
        bump
    )]
    pub expense: Account<'info, Expense>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

/// Approved if (a) an absolute majority of units voted yes, or
/// (b) the deadline passed, quorum was reached and yes > no.
pub fn is_approved(c: &Community, p: &Proposal, now: i64) -> Result<bool> {
    votes_approve(c, p.yes_votes, p.no_votes, p.deadline, now)
}

pub fn votes_approve(c: &Community, yes_votes: u16, no_votes: u16, deadline: i64, now: i64) -> Result<bool> {
    let yes = yes_votes as u64;
    let no = no_votes as u64;
    let units = c.unit_count as u64;
    if yes * 2 > units {
        return Ok(true);
    }
    // ceil(units * quorum_bps / 10000)
    let quorum = (units * c.quorum_bps as u64).div_ceil(BPS_DENOMINATOR);
    Ok(now > deadline && yes + no >= quorum && yes > no)
}

pub fn handler(ctx: Context<ExecuteProposal>) -> Result<()> {
    let c = &ctx.accounts.community;
    let p = &ctx.accounts.proposal;
    require!(!p.executed, CuentasError::ProposalAlreadyExecuted);
    let now = Clock::get()?.unix_timestamp;
    require!(is_approved(c, p, now)?, CuentasError::ProposalNotApproved);

    let expected_vault = match p.source {
        VaultSource::Operating => c.operating_vault,
        VaultSource::Reserve => c.reserve_vault,
    };
    require_keys_eq!(ctx.accounts.source_vault.key(), expected_vault, CuentasError::Unauthorized);

    let amount = p.amount;
    transfer_from_vault(
        c,
        &ctx.accounts.source_vault,
        &ctx.accounts.vendor_token,
        &ctx.accounts.mint,
        &ctx.accounts.token_program,
        amount,
    )?;

    let p = &mut ctx.accounts.proposal;
    p.executed = true;
    let c = &mut ctx.accounts.community;
    let e = &mut ctx.accounts.expense;
    e.community = c.key();
    e.kind = ExpenseKind::Extraordinary;
    e.category = None;
    e.vendor = p.vendor;
    e.amount = amount;
    e.description = p.description.clone();
    e.receipt_uri = p.quote_uri.clone();
    e.period = c.current_period;
    e.timestamp = now;
    e.index = c.expense_count;
    c.expense_count = c.expense_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    Ok(())
}
