use anchor_lang::prelude::*;

/// A building / HOA. PDA: ["community", admin, name].
#[account]
#[derive(InitSpace)]
pub struct Community {
    pub admin: Pubkey,
    #[max_len(32)]
    pub name: String,
    pub mint: Pubkey,
    /// Token account owned by this PDA: pays budget, petty cash and operating proposals.
    pub operating_vault: Pubkey,
    /// Token account owned by this PDA: receives the reserve surcharge.
    pub reserve_vault: Pubkey,
    pub quorum_bps: u16,
    pub reserve_bps: u16,
    pub petty_cash_cap: u64,
    pub petty_cash_spent: u64,
    /// Running sum of all budget category caps (kept in sync by `set_budget_category`).
    pub monthly_budget: u64,
    /// Sum of all unit aliquots; capped at 10000.
    pub total_aliquot_bps: u16,
    pub current_period: u32,
    pub unit_count: u16,
    pub category_count: u16,
    pub proposal_count: u32,
    pub expense_count: u64,
    pub bump: u8,
}

impl Community {
    /// Total budget used to compute fees: categories + petty cash.
    pub fn total_monthly_budget(&self) -> Option<u64> {
        self.monthly_budget.checked_add(self.petty_cash_cap)
    }
}

/// An apartment. PDA: ["unit", community, label].
#[account]
#[derive(InitSpace)]
pub struct Unit {
    pub community: Pubkey,
    pub owner: Pubkey,
    #[max_len(16)]
    pub label: String,
    pub aliquot_bps: u16,
    /// 0 = never paid.
    pub last_paid_period: u32,
    pub bump: u8,
}

/// A monthly budget line. PDA: ["category", community, name].
#[account]
#[derive(InitSpace)]
pub struct BudgetCategory {
    pub community: Pubkey,
    #[max_len(32)]
    pub name: String,
    pub monthly_cap: u64,
    pub spent_this_period: u64,
    /// Period that `spent_this_period` refers to (reset lazily when stale).
    pub period: u32,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ExpenseKind {
    Budget,
    PettyCash,
    Extraordinary,
}

/// Public record of every payment out of a vault. PDA: ["expense", community, index_le].
#[account]
#[derive(InitSpace)]
pub struct Expense {
    pub community: Pubkey,
    pub kind: ExpenseKind,
    pub category: Option<Pubkey>,
    /// Wallet that owns the token account that received the funds.
    pub vendor: Pubkey,
    pub amount: u64,
    #[max_len(64)]
    pub description: String,
    #[max_len(200)]
    pub receipt_uri: String,
    pub period: u32,
    pub timestamp: i64,
    pub index: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum VaultSource {
    Operating,
    Reserve,
}

/// Extraordinary expense voted by residents. PDA: ["proposal", community, index_le].
#[account]
#[derive(InitSpace)]
pub struct Proposal {
    pub community: Pubkey,
    #[max_len(64)]
    pub description: String,
    pub amount: u64,
    pub vendor: Pubkey,
    #[max_len(200)]
    pub quote_uri: String,
    pub source: VaultSource,
    pub yes_votes: u16,
    pub no_votes: u16,
    pub deadline: i64,
    pub executed: bool,
    pub index: u32,
}

/// A change to the budget rules voted by residents: set a category's monthly cap
/// (creating the category if needed) or change the petty cash cap.
/// PDA: ["budget_proposal", community, index_le]. Shares `community.proposal_count`
/// with payment proposals, so indexes are unique across both kinds.
#[account]
#[derive(InitSpace)]
pub struct BudgetProposal {
    pub community: Pubkey,
    /// Category to create/update. Ignored when `is_petty_cash` is true.
    #[max_len(32)]
    pub category_name: String,
    pub is_petty_cash: bool,
    pub new_cap: u64,
    /// Cap at proposal time (0 for a new category), shown to voters.
    pub old_cap: u64,
    pub yes_votes: u16,
    pub no_votes: u16,
    pub deadline: i64,
    pub executed: bool,
    pub index: u32,
}

/// One per (proposal, unit). PDA: ["vote", proposal, unit]. Works for both
/// payment proposals and budget proposals.
#[account]
#[derive(InitSpace)]
pub struct VoteRecord {
    pub proposal: Pubkey,
    pub unit: Pubkey,
    pub approve: bool,
}

#[event]
pub struct FeePaid {
    pub community: Pubkey,
    pub unit: Pubkey,
    pub period: u32,
    pub base: u64,
    pub reserve: u64,
}
