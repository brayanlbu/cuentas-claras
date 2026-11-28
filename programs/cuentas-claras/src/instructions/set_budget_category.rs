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

/// Setup phase only (before any unit exists): creates the category or updates
/// its cap. Afterwards budget changes go through `create_budget_proposal`.
pub fn handler(ctx: Context<SetBudgetCategory>, name: String, monthly_cap: u64) -> Result<()> {
    validate_text(&name, MAX_NAME_LEN, false)?;
    require!(ctx.accounts.community.unit_count == 0, CuentasError::BudgetChangeRequiresVote);
    let bump = ctx.bumps.category;
    apply_category_cap(&mut ctx.accounts.community, &mut ctx.accounts.category, name, monthly_cap, bump)
}

/// Creates or updates a category cap, keeping `community.monthly_budget` equal
/// to the sum of all category caps (so `pay_fee` needs no extra accounts).
pub fn apply_category_cap(
    c: &mut Account<Community>,
    cat: &mut Account<BudgetCategory>,
    name: String,
    monthly_cap: u64,
    bump: u8,
) -> Result<()> {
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
        cat.bump = bump;
        c.category_count = c.category_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    }
    cat.monthly_cap = monthly_cap;
    Ok(())
}
