use anchor_lang::prelude::*;

use crate::{constants::*, error::CuentasError, state::*};

#[derive(Accounts)]
pub struct Vote<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub community: Account<'info, Community>,
    #[account(
        has_one = owner @ CuentasError::Unauthorized,
        constraint = unit.community == community.key() @ CuentasError::Unauthorized,
    )]
    pub unit: Account<'info, Unit>,
    #[account(mut, constraint = proposal.community == community.key() @ CuentasError::Unauthorized)]
    pub proposal: Account<'info, Proposal>,
    /// init_if_needed so a second vote fails with a clear `AlreadyVoted`
    /// instead of a generic "account already in use".
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + VoteRecord::INIT_SPACE,
        seeds = [VOTE_SEED, proposal.key().as_ref(), unit.key().as_ref()],
        bump
    )]
    pub vote_record: Account<'info, VoteRecord>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<Vote>, approve: bool) -> Result<()> {
    let record = &mut ctx.accounts.vote_record;
    require!(record.proposal == Pubkey::default(), CuentasError::AlreadyVoted);

    let p = &mut ctx.accounts.proposal;
    require!(!p.executed, CuentasError::VotingClosed);
    require!(Clock::get()?.unix_timestamp <= p.deadline, CuentasError::VotingClosed);

    if approve {
        p.yes_votes = p.yes_votes.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    } else {
        p.no_votes = p.no_votes.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    }
    record.proposal = p.key();
    record.unit = ctx.accounts.unit.key();
    record.approve = approve;
    Ok(())
}
