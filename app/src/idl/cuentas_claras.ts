/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/cuentas_claras.json`.
 */
export type CuentasClaras = {
  "address": "HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym",
  "metadata": {
    "name": "cuentasClaras",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "addUnit",
      "discriminator": [
        147,
        1,
        116,
        206,
        168,
        10,
        50,
        166
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "unit",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "arg",
                "path": "label"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "label",
          "type": "string"
        },
        {
          "name": "owner",
          "type": "pubkey"
        },
        {
          "name": "aliquotBps",
          "type": "u16"
        }
      ]
    },
    {
      "name": "advancePeriod",
      "discriminator": [
        177,
        230,
        7,
        209,
        130,
        53,
        232,
        106
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "createCommunity",
      "discriminator": [
        203,
        214,
        176,
        194,
        13,
        207,
        22,
        60
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "community",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  109,
                  117,
                  110,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "admin"
              },
              {
                "kind": "arg",
                "path": "name"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "operatingVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  105,
                  110,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "community"
              }
            ]
          }
        },
        {
          "name": "reserveVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  115,
                  101,
                  114,
                  118,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "community"
              }
            ]
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "quorumBps",
          "type": "u16"
        },
        {
          "name": "reserveBps",
          "type": "u16"
        },
        {
          "name": "pettyCashCap",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createProposal",
      "discriminator": [
        132,
        116,
        68,
        174,
        216,
        160,
        198,
        22
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "proposal",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  112,
                  111,
                  115,
                  97,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "account",
                "path": "community.proposalCount",
                "account": "community"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "description",
          "type": "string"
        },
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "vendor",
          "type": "pubkey"
        },
        {
          "name": "quoteUri",
          "type": "string"
        },
        {
          "name": "deadline",
          "type": "i64"
        },
        {
          "name": "source",
          "type": {
            "defined": {
              "name": "vaultSource"
            }
          }
        }
      ]
    },
    {
      "name": "executeProposal",
      "discriminator": [
        186,
        60,
        116,
        133,
        108,
        128,
        111,
        28
      ],
      "accounts": [
        {
          "name": "executor",
          "docs": [
            "Anyone can execute an approved proposal; they only pay the Expense rent."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "proposal",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "community"
          ]
        },
        {
          "name": "sourceVault",
          "docs": [
            "Must be the vault chosen in the proposal (checked in the handler)."
          ],
          "writable": true
        },
        {
          "name": "vendorToken",
          "docs": [
            "Must belong to the vendor the residents voted for."
          ],
          "writable": true
        },
        {
          "name": "expense",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  120,
                  112,
                  101,
                  110,
                  115,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "account",
                "path": "community.expenseCount",
                "account": "community"
              }
            ]
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "payFee",
      "discriminator": [
        98,
        25,
        152,
        0,
        46,
        9,
        186,
        61
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "unit"
          ]
        },
        {
          "name": "community"
        },
        {
          "name": "unit",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "community"
          ]
        },
        {
          "name": "ownerToken",
          "writable": true
        },
        {
          "name": "operatingVault",
          "writable": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "reserveVault",
          "writable": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": []
    },
    {
      "name": "setBudgetCategory",
      "discriminator": [
        234,
        181,
        156,
        89,
        215,
        9,
        54,
        15
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "category",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  116,
                  101,
                  103,
                  111,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "arg",
                "path": "name"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "monthlyCap",
          "type": "u64"
        }
      ]
    },
    {
      "name": "spendFromBudget",
      "discriminator": [
        9,
        194,
        115,
        185,
        47,
        225,
        177,
        41
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "category",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "community"
          ]
        },
        {
          "name": "operatingVault",
          "writable": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "vendorToken",
          "docs": [
            "The vendor's token account: money goes here directly, never to the admin."
          ],
          "writable": true
        },
        {
          "name": "expense",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  120,
                  112,
                  101,
                  110,
                  115,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "account",
                "path": "community.expenseCount",
                "account": "community"
              }
            ]
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "description",
          "type": "string"
        },
        {
          "name": "receiptUri",
          "type": "string"
        }
      ]
    },
    {
      "name": "spendPettyCash",
      "discriminator": [
        189,
        143,
        196,
        154,
        47,
        207,
        233,
        73
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "community",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "community"
          ]
        },
        {
          "name": "operatingVault",
          "writable": true,
          "relations": [
            "community"
          ]
        },
        {
          "name": "vendorToken",
          "writable": true
        },
        {
          "name": "expense",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  120,
                  112,
                  101,
                  110,
                  115,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "community"
              },
              {
                "kind": "account",
                "path": "community.expenseCount",
                "account": "community"
              }
            ]
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "description",
          "type": "string"
        },
        {
          "name": "receiptUri",
          "type": "string"
        }
      ]
    },
    {
      "name": "vote",
      "discriminator": [
        227,
        110,
        155,
        23,
        136,
        126,
        172,
        25
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true,
          "relations": [
            "unit"
          ]
        },
        {
          "name": "community"
        },
        {
          "name": "unit"
        },
        {
          "name": "proposal",
          "writable": true
        },
        {
          "name": "voteRecord",
          "docs": [
            "init_if_needed so a second vote fails with a clear `AlreadyVoted`",
            "instead of a generic \"account already in use\"."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "proposal"
              },
              {
                "kind": "account",
                "path": "unit"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "approve",
          "type": "bool"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "budgetCategory",
      "discriminator": [
        87,
        44,
        232,
        81,
        67,
        74,
        206,
        222
      ]
    },
    {
      "name": "community",
      "discriminator": [
        192,
        73,
        211,
        158,
        178,
        81,
        19,
        112
      ]
    },
    {
      "name": "expense",
      "discriminator": [
        49,
        167,
        206,
        160,
        209,
        254,
        24,
        100
      ]
    },
    {
      "name": "proposal",
      "discriminator": [
        26,
        94,
        189,
        187,
        116,
        136,
        53,
        33
      ]
    },
    {
      "name": "unit",
      "discriminator": [
        9,
        229,
        70,
        148,
        112,
        136,
        194,
        16
      ]
    },
    {
      "name": "voteRecord",
      "discriminator": [
        112,
        9,
        123,
        165,
        234,
        9,
        157,
        167
      ]
    }
  ],
  "events": [
    {
      "name": "feePaid",
      "discriminator": [
        159,
        12,
        52,
        212,
        249,
        36,
        24,
        18
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Only the community admin can do this"
    },
    {
      "code": 6001,
      "name": "budgetCapExceeded",
      "msg": "This expense exceeds the category's monthly budget"
    },
    {
      "code": 6002,
      "name": "pettyCashCapExceeded",
      "msg": "This expense exceeds the petty cash limit for this period"
    },
    {
      "code": 6003,
      "name": "alreadyPaidThisPeriod",
      "msg": "This unit already paid its fee for the current period"
    },
    {
      "code": 6004,
      "name": "alreadyVoted",
      "msg": "This unit already voted on this proposal"
    },
    {
      "code": 6005,
      "name": "votingClosed",
      "msg": "Voting on this proposal is closed"
    },
    {
      "code": 6006,
      "name": "proposalNotApproved",
      "msg": "The proposal has not been approved by the residents"
    },
    {
      "code": 6007,
      "name": "proposalAlreadyExecuted",
      "msg": "The proposal was already executed"
    },
    {
      "code": 6008,
      "name": "receiptRequired",
      "msg": "A receipt URL is required"
    },
    {
      "code": 6009,
      "name": "insufficientVaultFunds",
      "msg": "The vault does not have enough funds"
    },
    {
      "code": 6010,
      "name": "invalidText",
      "msg": "Text field is empty or too long"
    },
    {
      "code": 6011,
      "name": "invalidBps",
      "msg": "Invalid basis points value"
    },
    {
      "code": 6012,
      "name": "aliquotOverflow",
      "msg": "Aliquots of all units cannot exceed 100%"
    },
    {
      "code": 6013,
      "name": "invalidAmount",
      "msg": "Amount must be greater than zero"
    },
    {
      "code": 6014,
      "name": "invalidDeadline",
      "msg": "Deadline must be in the future"
    },
    {
      "code": 6015,
      "name": "invalidVendor",
      "msg": "Token account does not belong to the expected vendor or mint"
    },
    {
      "code": 6016,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "budgetCategory",
      "docs": [
        "A monthly budget line. PDA: [\"category\", community, name]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "community",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "monthlyCap",
            "type": "u64"
          },
          {
            "name": "spentThisPeriod",
            "type": "u64"
          },
          {
            "name": "period",
            "docs": [
              "Period that `spent_this_period` refers to (reset lazily when stale)."
            ],
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "community",
      "docs": [
        "A building / HOA. PDA: [\"community\", admin, name]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "operatingVault",
            "docs": [
              "Token account owned by this PDA: pays budget, petty cash and operating proposals."
            ],
            "type": "pubkey"
          },
          {
            "name": "reserveVault",
            "docs": [
              "Token account owned by this PDA: receives the reserve surcharge."
            ],
            "type": "pubkey"
          },
          {
            "name": "quorumBps",
            "type": "u16"
          },
          {
            "name": "reserveBps",
            "type": "u16"
          },
          {
            "name": "pettyCashCap",
            "type": "u64"
          },
          {
            "name": "pettyCashSpent",
            "type": "u64"
          },
          {
            "name": "monthlyBudget",
            "docs": [
              "Running sum of all budget category caps (kept in sync by `set_budget_category`)."
            ],
            "type": "u64"
          },
          {
            "name": "totalAliquotBps",
            "docs": [
              "Sum of all unit aliquots; capped at 10000."
            ],
            "type": "u16"
          },
          {
            "name": "currentPeriod",
            "type": "u32"
          },
          {
            "name": "unitCount",
            "type": "u16"
          },
          {
            "name": "categoryCount",
            "type": "u16"
          },
          {
            "name": "proposalCount",
            "type": "u32"
          },
          {
            "name": "expenseCount",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "expense",
      "docs": [
        "Public record of every payment out of a vault. PDA: [\"expense\", community, index_le]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "community",
            "type": "pubkey"
          },
          {
            "name": "kind",
            "type": {
              "defined": {
                "name": "expenseKind"
              }
            }
          },
          {
            "name": "category",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "vendor",
            "docs": [
              "Wallet that owns the token account that received the funds."
            ],
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "description",
            "type": "string"
          },
          {
            "name": "receiptUri",
            "type": "string"
          },
          {
            "name": "period",
            "type": "u32"
          },
          {
            "name": "timestamp",
            "type": "i64"
          },
          {
            "name": "index",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "expenseKind",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "budget"
          },
          {
            "name": "pettyCash"
          },
          {
            "name": "extraordinary"
          }
        ]
      }
    },
    {
      "name": "feePaid",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "community",
            "type": "pubkey"
          },
          {
            "name": "unit",
            "type": "pubkey"
          },
          {
            "name": "period",
            "type": "u32"
          },
          {
            "name": "base",
            "type": "u64"
          },
          {
            "name": "reserve",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "proposal",
      "docs": [
        "Extraordinary expense voted by residents. PDA: [\"proposal\", community, index_le]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "community",
            "type": "pubkey"
          },
          {
            "name": "description",
            "type": "string"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "vendor",
            "type": "pubkey"
          },
          {
            "name": "quoteUri",
            "type": "string"
          },
          {
            "name": "source",
            "type": {
              "defined": {
                "name": "vaultSource"
              }
            }
          },
          {
            "name": "yesVotes",
            "type": "u16"
          },
          {
            "name": "noVotes",
            "type": "u16"
          },
          {
            "name": "deadline",
            "type": "i64"
          },
          {
            "name": "executed",
            "type": "bool"
          },
          {
            "name": "index",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "unit",
      "docs": [
        "An apartment. PDA: [\"unit\", community, label]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "community",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "label",
            "type": "string"
          },
          {
            "name": "aliquotBps",
            "type": "u16"
          },
          {
            "name": "lastPaidPeriod",
            "docs": [
              "0 = never paid."
            ],
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "vaultSource",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "operating"
          },
          {
            "name": "reserve"
          }
        ]
      }
    },
    {
      "name": "voteRecord",
      "docs": [
        "One per (proposal, unit). PDA: [\"vote\", proposal, unit]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "unit",
            "type": "pubkey"
          },
          {
            "name": "approve",
            "type": "bool"
          }
        ]
      }
    }
  ]
};
