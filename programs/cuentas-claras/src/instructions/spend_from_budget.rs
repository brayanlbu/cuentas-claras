use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::CuentasError, state::*, utils::*};

#[derive(Accounts)]
pub struct SpendFromBudget<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        mut,
        has_one = admin @ CuentasError::Unauthorized,
        has_one = mint,
        has_one = operating_vault,
    )]
    pub community: Account<'info, Community>,
    #[account(mut, constraint = category.community == community.key() @ CuentasError::Unauthorized)]
    pub category: Account<'info, BudgetCategory>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut)]
    pub operating_vault: InterfaceAccount<'info, TokenAccount>,
    /// The vendor's token account: money goes here directly, never to the admin.
    #[account(mut, token::mint = mint)]
    pub vendor_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        init,
        payer = admin,
        space = 8 + Expense::INIT_SPACE,
        seeds = [EXPENSE_SEED, community.key().as_ref(), &community.expense_count.to_le_bytes()],
        bump
    )]
    pub expense: Account<'info, Expense>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<SpendFromBudget>,
    amount: u64,
    description: String,
    receipt_uri: String,
) -> Result<()> {
    require!(amount > 0, CuentasError::InvalidAmount);
    validate_text(&description, MAX_DESCRIPTION_LEN, false)?;
    require!(!receipt_uri.trim().is_empty(), CuentasError::ReceiptRequired);
    validate_text(&receipt_uri, MAX_URI_LEN, false)?;

    let period = ctx.accounts.community.current_period;
    let cat = &mut ctx.accounts.category;
    if cat.period != period {
        cat.period = period;
        cat.spent_this_period = 0;
    }
    let new_spent = cat
        .spent_this_period
        .checked_add(amount)
        .ok_or(CuentasError::MathOverflow)?;
    require!(new_spent <= cat.monthly_cap, CuentasError::BudgetCapExceeded);
    cat.spent_this_period = new_spent;
    let category_key = cat.key();

    transfer_from_vault(
        &ctx.accounts.community,
        &ctx.accounts.operating_vault,
        &ctx.accounts.vendor_token,
        &ctx.accounts.mint,
        &ctx.accounts.token_program,
        amount,
    )?;

    let c = &mut ctx.accounts.community;
    let e = &mut ctx.accounts.expense;
    e.community = c.key();
    e.kind = ExpenseKind::Budget;
    e.category = Some(category_key);
    e.vendor = ctx.accounts.vendor_token.owner;
    e.amount = amount;
    e.description = description;
    e.receipt_uri = receipt_uri;
    e.period = period;
    e.timestamp = Clock::get()?.unix_timestamp;
    e.index = c.expense_count;
    c.expense_count = c.expense_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    Ok(())
}
