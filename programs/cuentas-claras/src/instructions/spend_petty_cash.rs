use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::CuentasError, state::*, utils::*};

#[derive(Accounts)]
pub struct SpendPettyCash<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        mut,
        has_one = admin @ CuentasError::Unauthorized,
        has_one = mint,
        has_one = operating_vault,
    )]
    pub community: Account<'info, Community>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut)]
    pub operating_vault: InterfaceAccount<'info, TokenAccount>,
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
    ctx: Context<SpendPettyCash>,
    amount: u64,
    description: String,
    receipt_uri: String,
) -> Result<()> {
    require!(amount > 0, CuentasError::InvalidAmount);
    validate_text(&description, MAX_DESCRIPTION_LEN, false)?;
    require!(!receipt_uri.trim().is_empty(), CuentasError::ReceiptRequired);
    validate_text(&receipt_uri, MAX_URI_LEN, false)?;

    let c = &ctx.accounts.community;
    let new_spent = c
        .petty_cash_spent
        .checked_add(amount)
        .ok_or(CuentasError::MathOverflow)?;
    require!(new_spent <= c.petty_cash_cap, CuentasError::PettyCashCapExceeded);

    transfer_from_vault(
        c,
        &ctx.accounts.operating_vault,
        &ctx.accounts.vendor_token,
        &ctx.accounts.mint,
        &ctx.accounts.token_program,
        amount,
    )?;

    let c = &mut ctx.accounts.community;
    c.petty_cash_spent = new_spent;
    let e = &mut ctx.accounts.expense;
    e.community = c.key();
    e.kind = ExpenseKind::PettyCash;
    e.category = None;
    e.vendor = ctx.accounts.vendor_token.owner;
    e.amount = amount;
    e.description = description;
    e.receipt_uri = receipt_uri;
    e.period = c.current_period;
    e.timestamp = Clock::get()?.unix_timestamp;
    e.index = c.expense_count;
    c.expense_count = c.expense_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    Ok(())
}
