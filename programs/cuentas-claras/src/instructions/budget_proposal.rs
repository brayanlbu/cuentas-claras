//! Budget changes voted by residents: once the building has units, the admin
//! can no longer change category caps or the petty cash cap directly.
use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::CuentasError,
    instructions::{execute_proposal::votes_approve, set_budget_category::apply_category_cap},
    state::*,
    utils::validate_text,
};

// ---------------------------------------------------------------------------
// create_budget_proposal
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(category_name: String)]
pub struct CreateBudgetProposal<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, has_one = admin @ CuentasError::Unauthorized)]
    pub community: Account<'info, Community>,
    /// CHECK: category PDA for `category_name`; may not exist yet (new category).
    /// Only read to show the current cap to voters.
    #[account(seeds = [CATEGORY_SEED, community.key().as_ref(), category_name.as_bytes()], bump)]
    pub category: UncheckedAccount<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + BudgetProposal::INIT_SPACE,
        seeds = [BUDGET_PROPOSAL_SEED, community.key().as_ref(), &community.proposal_count.to_le_bytes()],
        bump
    )]
    pub budget_proposal: Account<'info, BudgetProposal>,
    pub system_program: Program<'info, System>,
}

/// `is_petty_cash = true` proposes a new petty cash cap (pass an empty `category_name`).
pub fn create_handler(
    ctx: Context<CreateBudgetProposal>,
    category_name: String,
    is_petty_cash: bool,
    new_cap: u64,
    deadline: i64,
) -> Result<()> {
    validate_text(&category_name, MAX_NAME_LEN, is_petty_cash)?;
    require!(deadline > Clock::get()?.unix_timestamp, CuentasError::InvalidDeadline);

    let c = &mut ctx.accounts.community;
    let old_cap = if is_petty_cash {
        c.petty_cash_cap
    } else {
        let info = ctx.accounts.category.to_account_info();
        if info.owner == &crate::ID && !info.data_is_empty() {
            let data = info.try_borrow_data()?;
            BudgetCategory::try_deserialize(&mut &data[..])?.monthly_cap
        } else {
            0
        }
    };

    let p = &mut ctx.accounts.budget_proposal;
    p.community = c.key();
    p.category_name = if is_petty_cash { String::new() } else { category_name };
    p.is_petty_cash = is_petty_cash;
    p.new_cap = new_cap;
    p.old_cap = old_cap;
    p.yes_votes = 0;
    p.no_votes = 0;
    p.deadline = deadline;
    p.executed = false;
    p.index = c.proposal_count;
    c.proposal_count = c.proposal_count.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// vote_budget
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct VoteBudget<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub community: Account<'info, Community>,
    #[account(
        has_one = owner @ CuentasError::Unauthorized,
        constraint = unit.community == community.key() @ CuentasError::Unauthorized,
    )]
    pub unit: Account<'info, Unit>,
    #[account(mut, constraint = budget_proposal.community == community.key() @ CuentasError::Unauthorized)]
    pub budget_proposal: Account<'info, BudgetProposal>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + VoteRecord::INIT_SPACE,
        seeds = [VOTE_SEED, budget_proposal.key().as_ref(), unit.key().as_ref()],
        bump
    )]
    pub vote_record: Account<'info, VoteRecord>,
    pub system_program: Program<'info, System>,
}

pub fn vote_handler(ctx: Context<VoteBudget>, approve: bool) -> Result<()> {
    let record = &mut ctx.accounts.vote_record;
    require!(record.proposal == Pubkey::default(), CuentasError::AlreadyVoted);

    let p = &mut ctx.accounts.budget_proposal;
    require!(!p.executed, CuentasError::VotingClosed);
    require!(Clock::get()?.unix_timestamp <= p.deadline, CuentasError::VotingClosed);

    if approve {
        p.yes_votes = p.yes_votes.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    } else {
        p.no_votes = p.no_votes.checked_add(1).ok_or(CuentasError::MathOverflow)?;
    }
    record.proposal = p.key();
    record.unit = ctx.accounts.unit.key();
    record.approve = approve;
    Ok(())
}

fn check_executable(c: &Community, p: &BudgetProposal) -> Result<()> {
    require!(!p.executed, CuentasError::ProposalAlreadyExecuted);
    let now = Clock::get()?.unix_timestamp;
    require!(
        votes_approve(c, p.yes_votes, p.no_votes, p.deadline, now)?,
        CuentasError::ProposalNotApproved
    );
    Ok(())
}

// ---------------------------------------------------------------------------
// execute_budget_proposal (category caps)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct ExecuteBudgetProposal<'info> {
    /// Anyone can execute an approved change; they pay rent if the category is new.
    #[account(mut)]
    pub executor: Signer<'info>,
    #[account(mut)]
    pub community: Account<'info, Community>,
    #[account(
        mut,
        constraint = budget_proposal.community == community.key() @ CuentasError::Unauthorized,
        constraint = !budget_proposal.is_petty_cash @ CuentasError::Unauthorized,
    )]
    pub budget_proposal: Account<'info, BudgetProposal>,
    #[account(
        init_if_needed,
        payer = executor,
        space = 8 + BudgetCategory::INIT_SPACE,
        seeds = [CATEGORY_SEED, community.key().as_ref(), budget_proposal.category_name.as_bytes()],
        bump
    )]
    pub category: Account<'info, BudgetCategory>,
    pub system_program: Program<'info, System>,
}

pub fn execute_handler(ctx: Context<ExecuteBudgetProposal>) -> Result<()> {
    check_executable(&ctx.accounts.community, &ctx.accounts.budget_proposal)?;
    let name = ctx.accounts.budget_proposal.category_name.clone();
    let new_cap = ctx.accounts.budget_proposal.new_cap;
    let bump = ctx.bumps.category;
    apply_category_cap(&mut ctx.accounts.community, &mut ctx.accounts.category, name, new_cap, bump)?;
    ctx.accounts.budget_proposal.executed = true;
    Ok(())
}

// ---------------------------------------------------------------------------
// execute_petty_cash_proposal
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct ExecutePettyCashProposal<'info> {
    pub executor: Signer<'info>,
    #[account(mut)]
    pub community: Account<'info, Community>,
    #[account(
        mut,
        constraint = budget_proposal.community == community.key() @ CuentasError::Unauthorized,
        constraint = budget_proposal.is_petty_cash @ CuentasError::Unauthorized,
    )]
    pub budget_proposal: Account<'info, BudgetProposal>,
}

pub fn execute_petty_cash_handler(ctx: Context<ExecutePettyCashProposal>) -> Result<()> {
    check_executable(&ctx.accounts.community, &ctx.accounts.budget_proposal)?;
    ctx.accounts.community.petty_cash_cap = ctx.accounts.budget_proposal.new_cap;
    ctx.accounts.budget_proposal.executed = true;
    Ok(())
}
