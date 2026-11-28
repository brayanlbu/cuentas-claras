pub const COMMUNITY_SEED: &[u8] = b"community";
pub const OPERATING_VAULT_SEED: &[u8] = b"operating";
pub const RESERVE_VAULT_SEED: &[u8] = b"reserve";
pub const UNIT_SEED: &[u8] = b"unit";
pub const CATEGORY_SEED: &[u8] = b"category";
pub const EXPENSE_SEED: &[u8] = b"expense";
pub const PROPOSAL_SEED: &[u8] = b"proposal";
pub const VOTE_SEED: &[u8] = b"vote";
pub const BUDGET_PROPOSAL_SEED: &[u8] = b"budget_proposal";

/// Basis points denominator (10000 = 100%).
pub const BPS_DENOMINATOR: u64 = 10_000;

pub const MAX_NAME_LEN: usize = 32;
pub const MAX_LABEL_LEN: usize = 16;
pub const MAX_DESCRIPTION_LEN: usize = 64;
pub const MAX_URI_LEN: usize = 200;
