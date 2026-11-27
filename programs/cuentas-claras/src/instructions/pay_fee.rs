use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{error::CuentasError, state::*, utils::apply_bps};

#[derive(Accounts)]
pub struct PayFee<'info> {
    pub owner: Signer<'info>,
    #[account(has_one = mint, has_one = operating_vault, has_one = reserve_vault)]
    pub community: Account<'info, Community>,
    #[account(
        mut,
        has_one = owner @ CuentasError::Unauthorized,
        constraint = unit.community == community.key() @ CuentasError::Unauthorized,
    )]
    pub unit: Account<'info, Unit>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = owner)]
    pub owner_token: InterfaceAccount<'info, TokenAccount>,
    #[account(mut)]
    pub operating_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(mut)]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<PayFee>) -> Result<()> {
    let c = &ctx.accounts.community;
    let unit = &mut ctx.accounts.unit;
    require!(unit.last_paid_period < c.current_period, CuentasError::AlreadyPaidThisPeriod);

    let total = c.total_monthly_budget().ok_or(CuentasError::MathOverflow)?;
    let base = apply_bps(total, unit.aliquot_bps)?;
    let reserve = apply_bps(base, c.reserve_bps)?;
    require!(base > 0, CuentasError::InvalidAmount);

    let decimals = ctx.accounts.mint.decimals;
    let program_id = ctx.accounts.token_program.key();
    for (to, amount) in [
        (&ctx.accounts.operating_vault, base),
        (&ctx.accounts.reserve_vault, reserve),
    ] {
        if amount == 0 {
            continue;
        }
        let cpi = CpiContext::new(
            program_id,
            TransferChecked {
                from: ctx.accounts.owner_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: to.to_account_info(),
                authority: ctx.accounts.owner.to_account_info(),
            },
        );
        token_interface::transfer_checked(cpi, amount, decimals)?;
    }

    unit.last_paid_period = c.current_period;
    emit!(FeePaid {
        community: c.key(),
        unit: unit.key(),
        period: c.current_period,
        base,
        reserve,
    });
    Ok(())
}
