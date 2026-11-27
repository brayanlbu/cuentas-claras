use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::CuentasError, state::Community};

pub fn validate_text(s: &str, max: usize, allow_empty: bool) -> Result<()> {
    require!(s.len() <= max, CuentasError::InvalidText);
    require!(allow_empty || !s.trim().is_empty(), CuentasError::InvalidText);
    Ok(())
}

/// `amount * bps / 10000` with overflow checks.
pub fn apply_bps(amount: u64, bps: u16) -> Result<u64> {
    let v = (amount as u128)
        .checked_mul(bps as u128)
        .ok_or(CuentasError::MathOverflow)?
        / BPS_DENOMINATOR as u128;
    u64::try_from(v).map_err(|_| error!(CuentasError::MathOverflow))
}

/// Move tokens out of a community vault. The community PDA signs, so funds can
/// only leave through program instructions that enforced the rules first.
#[allow(clippy::too_many_arguments)]
pub fn transfer_from_vault<'info>(
    community: &Account<'info, Community>,
    vault: &InterfaceAccount<'info, TokenAccount>,
    to: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
    amount: u64,
) -> Result<()> {
    require!(vault.amount >= amount, CuentasError::InsufficientVaultFunds);
    let seeds: &[&[u8]] = &[
        COMMUNITY_SEED,
        community.admin.as_ref(),
        community.name.as_bytes(),
        &[community.bump],
    ];
    let signer: &[&[&[u8]]] = &[seeds];
    let cpi = CpiContext::new_with_signer(
        token_program.key(),
        TransferChecked {
            from: vault.to_account_info(),
            mint: mint.to_account_info(),
            to: to.to_account_info(),
            authority: community.to_account_info(),
        },
        signer,
    );
    token_interface::transfer_checked(cpi, amount, mint.decimals)
}
