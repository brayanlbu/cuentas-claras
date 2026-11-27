use anchor_lang::prelude::*;

use crate::{constants::*, error::CuentasError, state::*, utils::validate_text};

#[derive(Accounts)]
pub struct CreateProposal<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, has_one = admin @ CuentasError::Unauthorized)]
    pub community: Account<'info, Community>,
    #[account(
        init,
        payer = admin,
        space = 8 + Proposal::INIT_SPACE,
        seeds = [PROPOSAL_SEED, community.key().as_ref(), &community.proposal_count.to_le_bytes()],
        bump
    )]
    pub proposal: Account<'info, Proposal>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<CreateProposal>,
    description: String,
    amount: u64,
    vendor: Pubkey,
    quote_uri: String,
    deadline: i64,
    source: VaultSource,
) -> Result<()> {
    require!(amount > 0, CuentasError::InvalidAmount);
    validate_text(&description, MAX_DESCRIPTION_LEN, false)?;
    validate_text(&quote_uri, MAX_URI_LEN, true)?;
    require!(deadline > Clock::get()?.unix_timestamp, CuentasError::InvalidDeadline);

    let c = &mut ctx.accounts.community;
    let p = &mut ctx.accounts.proposal;
    p.community = c.key();
    p.description = description;
    p.amount = amount;
    p.vendor = vendor;
    p.quote_uri = quote_uri;
    p.source = source;
    p.yes_votes = 0;
    p.no_votes = 0;
    p.deadline = deadline;
    p.executed = false;
    p.index = c.proposal_count;
    c.proposal_count = c.proposal_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    Ok(())
}
