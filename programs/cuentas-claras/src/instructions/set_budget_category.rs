use anchor_lang::prelude::*;

use crate::{constants::*, error::CuentasError, state::*, utils::validate_text};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct SetBudgetCategory<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, has_one = admin @ CuentasError::Unauthorized)]
    pub community: Account<'info, Community>,
    #[account(
        init_if_needed,
        payer = admin,
        space = 8 + BudgetCategory::INIT_SPACE,
        seeds = [CATEGORY_SEED, community.key().as_ref(), name.as_bytes()],
        bump
    )]
    pub category: Account<'info, BudgetCategory>,
    pub system_program: Program<'info, System>,
}

/// Creates the category, or updates its cap. Keeps `community.monthly_budget`
/// equal to the sum of all category caps, so `pay_fee` needs no extra accounts.
pub fn handler(ctx: Context<SetBudgetCategory>, name: String, monthly_cap: u64) -> Result<()> {
    validate_text(&name, MAX_NAME_LEN, false)?;
    let c = &mut ctx.accounts.community;
    let cat = &mut ctx.accounts.category;

    let is_new = cat.community == Pubkey::default();
    let old_cap = if is_new { 0 } else { cat.monthly_cap };
    c.monthly_budget = c
        .monthly_budget
        .checked_sub(old_cap)
        .and_then(|v| v.checked_add(monthly_cap))
        .ok_or(CuentasError::MathOverflow)?;

    if is_new {
        cat.community = c.key();
        cat.name = name;
        cat.spent_this_period = 0;
        cat.period = c.current_period;
        cat.bump = ctx.bumps.category;
        c.category_count = c.category_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    }
    cat.monthly_cap = monthly_cap;
    Ok(())
}
