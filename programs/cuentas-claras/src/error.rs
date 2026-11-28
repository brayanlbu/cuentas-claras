use anchor_lang::prelude::*;

#[error_code]
pub enum CuentasError {
    #[msg("Only the community admin can do this")]
    Unauthorized,
    #[msg("This expense exceeds the category's monthly budget")]
    BudgetCapExceeded,
    #[msg("This expense exceeds the petty cash limit for this period")]
    PettyCashCapExceeded,
    #[msg("This unit already paid its fee for the current period")]
    AlreadyPaidThisPeriod,
    #[msg("This unit already voted on this proposal")]
    AlreadyVoted,
    #[msg("Voting on this proposal is closed")]
    VotingClosed,
    #[msg("The proposal has not been approved by the residents")]
    ProposalNotApproved,
    #[msg("The proposal was already executed")]
    ProposalAlreadyExecuted,
    #[msg("A receipt URL is required")]
    ReceiptRequired,
    #[msg("The vault does not have enough funds")]
    InsufficientVaultFunds,
    #[msg("Text field is empty or too long")]
    InvalidText,
    #[msg("Invalid basis points value")]
    InvalidBps,
    #[msg("Aliquots of all units cannot exceed 100%")]
    AliquotOverflow,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Deadline must be in the future")]
    InvalidDeadline,
    #[msg("Token account does not belong to the expected vendor or mint")]
    InvalidVendor,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Once the building has units, budget changes must be approved by residents")]
    BudgetChangeRequiresVote,
    #[msg("Votes can only be closed once the proposal is executed or its voting has ended")]
    VotingStillOpen,
}
