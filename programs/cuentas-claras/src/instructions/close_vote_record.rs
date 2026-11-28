use anchor_lang::prelude::*;

use crate::{error::CuentasError, state::*};

#[derive(Accounts)]
pub struct CloseVoteRecord<'info> {
    /// Anyone can close a finished vote (e.g. the admin cleaning up); the rent
    /// deposit always goes back to the unit owner who paid it.
    pub closer: Signer<'info>,
    pub unit: Account<'info, Unit>,
    /// CHECK: the payment `Proposal` or `BudgetProposal` the vote belongs to.
    /// Owner and discriminator are checked in the handler.
    pub proposal: UncheckedAccount<'info>,
    #[account(
        mut,
        close = owner,
        constraint = vote_record.proposal == proposal.key() @ CuentasError::Unauthorized,
        constraint = vote_record.unit == unit.key() @ CuentasError::Unauthorized,
    )]
    pub vote_record: Account<'info, VoteRecord>,
    /// Receives the refunded deposit: must be the unit owner.
    #[account(mut, address = unit.owner @ CuentasError::Unauthorized)]
    pub owner: SystemAccount<'info>,
}

/// Returns the vote's rent deposit to the voter once voting can no longer
/// change anything: the proposal was executed or its deadline passed.
pub fn handler(ctx: Context<CloseVoteRecord>) -> Result<()> {
    let info = ctx.accounts.proposal.to_account_info();
    require_keys_eq!(*info.owner, crate::ID, CuentasError::Unauthorized);
    let data = info.try_borrow_data()?;
    let (executed, deadline) = if data.starts_with(Proposal::DISCRIMINATOR) {
        let p = Proposal::try_deserialize(&mut &data[..])?;
        (p.executed, p.deadline)
    } else if data.starts_with(BudgetProposal::DISCRIMINATOR) {
        let p = BudgetProposal::try_deserialize(&mut &data[..])?;
        (p.executed, p.deadline)
    } else {
        return err!(CuentasError::Unauthorized);
    };
    let now = Clock::get()?.unix_timestamp;
    require!(executed || now > deadline, CuentasError::VotingStillOpen);
    Ok(())
}
