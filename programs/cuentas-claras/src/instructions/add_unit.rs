use anchor_lang::prelude::*;

use crate::{constants::*, error::CuentasError, state::*, utils::validate_text};

#[derive(Accounts)]
#[instruction(label: String)]
pub struct AddUnit<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, has_one = admin @ CuentasError::Unauthorized)]
    pub community: Account<'info, Community>,
    #[account(
        init,
        payer = admin,
        space = 8 + Unit::INIT_SPACE,
        seeds = [UNIT_SEED, community.key().as_ref(), label.as_bytes()],
        bump
    )]
    pub unit: Account<'info, Unit>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<AddUnit>, label: String, owner: Pubkey, aliquot_bps: u16) -> Result<()> {
    validate_text(&label, MAX_LABEL_LEN, false)?;
    require!(aliquot_bps > 0, CuentasError::InvalidBps);

    let c = &mut ctx.accounts.community;
    let total = c
        .total_aliquot_bps
        .checked_add(aliquot_bps)
        .ok_or(CuentasError::MathOverflow)?;
    require!(total as u64 <= BPS_DENOMINATOR, CuentasError::AliquotOverflow);
    c.total_aliquot_bps = total;
    c.unit_count = c.unit_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;

    let u = &mut ctx.accounts.unit;
    u.community = c.key();
    u.owner = owner;
    u.label = label;
    u.aliquot_bps = aliquot_bps;
    u.last_paid_period = 0;
    u.bump = ctx.bumps.unit;
    Ok(())
}
