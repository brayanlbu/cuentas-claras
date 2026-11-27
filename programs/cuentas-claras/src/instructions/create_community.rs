use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::CuentasError, state::Community, utils::validate_text};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct CreateCommunity<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Community::INIT_SPACE,
        seeds = [COMMUNITY_SEED, admin.key().as_ref(), name.as_bytes()],
        bump
    )]
    pub community: Account<'info, Community>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        init,
        payer = admin,
        seeds = [OPERATING_VAULT_SEED, community.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = community,
        token::token_program = token_program,
    )]
    pub operating_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(
        init,
        payer = admin,
        seeds = [RESERVE_VAULT_SEED, community.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = community,
        token::token_program = token_program,
    )]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<CreateCommunity>,
    name: String,
    quorum_bps: u16,
    reserve_bps: u16,
    petty_cash_cap: u64,
) -> Result<()> {
    validate_text(&name, MAX_NAME_LEN, false)?;
    require!(quorum_bps as u64 <= BPS_DENOMINATOR, CuentasError::InvalidBps);
    require!(reserve_bps as u64 <= BPS_DENOMINATOR, CuentasError::InvalidBps);

    let c = &mut ctx.accounts.community;
    c.admin = ctx.accounts.admin.key();
    c.name = name;
    c.mint = ctx.accounts.mint.key();
    c.operating_vault = ctx.accounts.operating_vault.key();
    c.reserve_vault = ctx.accounts.reserve_vault.key();
    c.quorum_bps = quorum_bps;
    c.reserve_bps = reserve_bps;
    c.petty_cash_cap = petty_cash_cap;
    c.petty_cash_spent = 0;
    c.monthly_budget = 0;
    c.total_aliquot_bps = 0;
    c.current_period = 1;
    c.unit_count = 0;
    c.category_count = 0;
    c.proposal_count = 0;
    c.expense_count = 0;
    c.bump = ctx.bumps.community;
    Ok(())
}
