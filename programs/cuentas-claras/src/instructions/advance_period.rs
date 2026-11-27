use anchor_lang::prelude::*;

use crate::{error::CuentasError, state::Community};

#[derive(Accounts)]
pub struct AdvancePeriod<'info> {
    pub admin: Signer<'info>,
    #[account(mut, has_one = admin @ CuentasError::Unauthorized)]
    pub community: Account<'info, Community>,
}

/// Starts a new month. Category counters reset lazily on their next spend.
pub fn handler(ctx: Context<AdvancePeriod>) -> Result<()> {
    let c = &mut ctx.accounts.community;
    c.current_period = c.current_period.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    c.petty_cash_spent = 0;
    Ok(())
}
