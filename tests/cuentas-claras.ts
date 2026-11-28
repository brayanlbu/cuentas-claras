import * as anchor from "@anchor-lang/core";
import { Program, BN } from "@anchor-lang/core";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import { expect } from "chai";
import { CuentasClaras } from "../target/types/cuentas_claras";

const USDC = 1_000_000; // 6 decimals
const usdc = (n: number) => new BN(n * USDC);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Asserts that `fn` fails with the given Anchor error name. */
async function expectError(fn: () => Promise<unknown>, code: string) {
  try {
    await fn();
  } catch (err: any) {
    const got = err?.error?.errorCode?.code ?? String(err);
    expect(got, String(err)).to.include(code);
    return;
  }
  expect.fail(`expected ${code} but the transaction succeeded`);
}

describe("cuentas-claras", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.cuentasClaras as Program<CuentasClaras>;
  const conn = provider.connection;
  const admin = (provider.wallet as anchor.Wallet).payer;
  const pid = program.programId;

  const name = "Torre de Prueba";
  const residents = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  const labels = ["Apto 1A", "Apto 1B", "Apto 2A"];
  const aliquots = [4000, 3000, 3000];
  const vendor = Keypair.generate();
  const outsider = Keypair.generate();

  let mint: PublicKey;
  let community: PublicKey;
  let operatingVault: PublicKey;
  let reserveVault: PublicKey;
  let vigilancia: PublicKey;
  let limpieza: PublicKey;
  let units: PublicKey[] = [];
  let residentTokens: PublicKey[] = [];
  let vendorToken: PublicKey;
  let adminToken: PublicKey;

  const pda = (...seeds: (Buffer | Uint8Array)[]) =>
    PublicKey.findProgramAddressSync(seeds, pid)[0];
  const u64le = (n: number | BN) => new BN(n).toArrayLike(Buffer, "le", 8);
  const u32le = (n: number) => new BN(n).toArrayLike(Buffer, "le", 4);
  const balance = async (ata: PublicKey) => Number((await getAccount(conn, ata)).amount);
  const nextExpense = async () => {
    const c = await program.account.community.fetch(community);
    return pda(Buffer.from("expense"), community.toBuffer(), u64le(c.expenseCount));
  };
  const nextProposal = async () => {
    const c = await program.account.community.fetch(community);
    return pda(Buffer.from("proposal"), community.toBuffer(), u32le(c.proposalCount));
  };

  const spendBudget = async (
    category: PublicKey,
    amount: number,
    opts: { signer?: Keypair; receipt?: string; to?: PublicKey } = {}
  ) => {
    const signer = opts.signer ?? admin;
    return program.methods
      .spendFromBudget(usdc(amount), "Pago de servicio", opts.receipt ?? "https://example.com/f.png")
      .accountsPartial({
        admin: signer.publicKey,
        community,
        category,
        mint,
        operatingVault,
        vendorToken: opts.to ?? vendorToken,
        expense: await nextExpense(),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers(signer === admin ? [] : [signer])
      .rpc();
  };

  const spendPetty = async (amount: number) =>
    program.methods
      .spendPettyCash(usdc(amount), "Bombillos pasillo", "https://example.com/r.png")
      .accountsPartial({
        admin: admin.publicKey,
        community,
        mint,
        operatingVault,
        vendorToken,
        expense: await nextExpense(),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

  const payFee = async (i: number, signer = residents[i]) =>
    program.methods
      .payFee()
      .accountsPartial({
        owner: signer.publicKey,
        community,
        unit: units[i],
        mint,
        ownerToken: residentTokens[i],
        operatingVault,
        reserveVault,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([signer])
      .rpc();

  const vote = async (proposal: PublicKey, i: number, approve: boolean) =>
    program.methods
      .vote(approve)
      .accountsPartial({
        owner: residents[i].publicKey,
        community,
        unit: units[i],
        proposal,
        voteRecord: pda(Buffer.from("vote"), proposal.toBuffer(), units[i].toBuffer()),
      })
      .signers([residents[i]])
      .rpc();

  const execute = async (proposal: PublicKey, sourceVault: PublicKey, to = vendorToken) =>
    program.methods
      .executeProposal()
      .accountsPartial({
        executor: admin.publicKey,
        community,
        proposal,
        mint,
        sourceVault,
        vendorToken: to,
        expense: await nextExpense(),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

  const createProposal = async (amount: number, deadlineSecs: number, source: object) => {
    const proposal = await nextProposal();
    await program.methods
      .createProposal(
        "Reparar bomba de agua",
        usdc(amount),
        vendor.publicKey,
        "https://example.com/cotizacion.pdf",
        new BN(Math.floor(Date.now() / 1000) + deadlineSecs),
        source as any
      )
      .accountsPartial({ admin: admin.publicKey, community, proposal })
      .rpc();
    return proposal;
  };

  const nextBudgetProposal = async () => {
    const c = await program.account.community.fetch(community);
    return pda(Buffer.from("budget_proposal"), community.toBuffer(), u32le(c.proposalCount));
  };
  const categoryPda = (n: string) => pda(Buffer.from("category"), community.toBuffer(), Buffer.from(n));
  const createBudgetProposal = async (name: string, isPettyCash: boolean, cap: number) => {
    const budgetProposal = await nextBudgetProposal();
    await program.methods
      .createBudgetProposal(name, isPettyCash, usdc(cap), new BN(Math.floor(Date.now() / 1000) + 3600))
      .accountsPartial({ admin: admin.publicKey, community, category: categoryPda(name), budgetProposal })
      .rpc();
    return budgetProposal;
  };
  const voteBudget = async (budgetProposal: PublicKey, i: number, approve: boolean) =>
    program.methods
      .voteBudget(approve)
      .accountsPartial({
        owner: residents[i].publicKey,
        community,
        unit: units[i],
        budgetProposal,
        voteRecord: pda(Buffer.from("vote"), budgetProposal.toBuffer(), units[i].toBuffer()),
      })
      .signers([residents[i]])
      .rpc();
  const executeBudget = async (budgetProposal: PublicKey, name: string) =>
    program.methods
      .executeBudgetProposal()
      .accountsPartial({ executor: admin.publicKey, community, budgetProposal, category: categoryPda(name) })
      .rpc();
  const executePetty = async (budgetProposal: PublicKey) =>
    program.methods
      .executePettyCashProposal()
      .accountsPartial({ executor: admin.publicKey, community, budgetProposal })
      .rpc();

  before(async () => {
    // Fund resident and outsider wallets with SOL for fees and rent.
    const tx = new Transaction();
    for (const kp of [...residents, outsider]) {
      tx.add(
        SystemProgram.transfer({
          fromPubkey: admin.publicKey,
          toPubkey: kp.publicKey,
          lamports: LAMPORTS_PER_SOL,
        })
      );
    }
    await provider.sendAndConfirm(tx);

    mint = await createMint(conn, admin, admin.publicKey, null, 6);
    for (const r of residents) {
      const ata = await getOrCreateAssociatedTokenAccount(conn, admin, mint, r.publicKey);
      await mintTo(conn, admin, mint, ata.address, admin, 1_000 * USDC);
      residentTokens.push(ata.address);
    }
    vendorToken = (await getOrCreateAssociatedTokenAccount(conn, admin, mint, vendor.publicKey)).address;
    adminToken = (await getOrCreateAssociatedTokenAccount(conn, admin, mint, admin.publicKey)).address;

    community = pda(Buffer.from("community"), admin.publicKey.toBuffer(), Buffer.from(name));
    operatingVault = pda(Buffer.from("operating"), community.toBuffer());
    reserveVault = pda(Buffer.from("reserve"), community.toBuffer());
    vigilancia = pda(Buffer.from("category"), community.toBuffer(), Buffer.from("Vigilancia"));
    limpieza = pda(Buffer.from("category"), community.toBuffer(), Buffer.from("Limpieza"));
    units = labels.map((l) => pda(Buffer.from("unit"), community.toBuffer(), Buffer.from(l)));
  });

  describe("setup", () => {
    it("creates a community with both vaults owned by the community PDA", async () => {
      await program.methods
        .createCommunity(name, 5000, 1000, usdc(50))
        .accountsPartial({
          admin: admin.publicKey,
          community,
          mint,
          operatingVault,
          reserveVault,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .rpc();

      const c = await program.account.community.fetch(community);
      expect(c.name).to.equal(name);
      expect(c.currentPeriod).to.equal(1);
      expect(c.operatingVault.toBase58()).to.equal(operatingVault.toBase58());
      for (const v of [operatingVault, reserveVault]) {
        const acc = await getAccount(conn, v);
        expect(acc.owner.toBase58()).to.equal(community.toBase58());
      }
    });

    it("sets budget categories and keeps the monthly budget in sync", async () => {
      for (const [cat, n, cap] of [
        [vigilancia, "Vigilancia", 400],
        [limpieza, "Limpieza", 100],
      ] as const) {
        await program.methods
          .setBudgetCategory(n, usdc(cap))
          .accountsPartial({ admin: admin.publicKey, community, category: cat })
          .rpc();
      }
      // Update an existing category: 100 -> 200.
      await program.methods
        .setBudgetCategory("Limpieza", usdc(200))
        .accountsPartial({ admin: admin.publicKey, community, category: limpieza })
        .rpc();

      const c = await program.account.community.fetch(community);
      expect(c.categoryCount).to.equal(2);
      expect(c.monthlyBudget.toNumber()).to.equal(600 * USDC);
    });

    it("adds units and rejects aliquots above 100%", async () => {
      for (let i = 0; i < 3; i++) {
        await program.methods
          .addUnit(labels[i], residents[i].publicKey, aliquots[i])
          .accountsPartial({ admin: admin.publicKey, community, unit: units[i] })
          .rpc();
      }
      const extra = pda(Buffer.from("unit"), community.toBuffer(), Buffer.from("Apto 9Z"));
      await expectError(
        () =>
          program.methods
            .addUnit("Apto 9Z", outsider.publicKey, 1)
            .accountsPartial({ admin: admin.publicKey, community, unit: extra })
            .rpc(),
        "AliquotOverflow"
      );
      const c = await program.account.community.fetch(community);
      expect(c.unitCount).to.equal(3);
    });

    it("only the admin can configure the community", async () => {
      const cat = pda(Buffer.from("category"), community.toBuffer(), Buffer.from("Hack"));
      await expectError(
        () =>
          program.methods
            .setBudgetCategory("Hack", usdc(1))
            .accountsPartial({ admin: outsider.publicKey, community, category: cat })
            .signers([outsider])
            .rpc(),
        "Unauthorized"
      );
    });
  });

  describe("budget governance", () => {
    it("after setup, the admin cannot change the budget directly", async () => {
      await expectError(
        () =>
          program.methods
            .setBudgetCategory("Vigilancia", usdc(10_000))
            .accountsPartial({ admin: admin.publicKey, community, category: vigilancia })
            .rpc(),
        "BudgetChangeRequiresVote"
      );
    });
  });

  describe("fees", () => {
    it("splits a fee between the operating and reserve vaults", async () => {
      // total budget = 600 categories + 50 petty cash = 650; unit 1A = 40%
      await payFee(0);
      expect(await balance(operatingVault)).to.equal(260 * USDC);
      expect(await balance(reserveVault)).to.equal(26 * USDC); // 10% surcharge
      expect(await balance(residentTokens[0])).to.equal((1000 - 286) * USDC);
      const u = await program.account.unit.fetch(units[0]);
      expect(u.lastPaidPeriod).to.equal(1);
    });

    it("rejects a second payment in the same period", async () => {
      await expectError(() => payFee(0), "AlreadyPaidThisPeriod");
    });

    it("rejects paying a fee for someone else's unit", async () => {
      await expectError(() => payFee(1, residents[0]), "Unauthorized");
    });

    it("collects the rest of the building", async () => {
      await payFee(1);
      await payFee(2);
      expect(await balance(operatingVault)).to.equal(650 * USDC);
      expect(await balance(reserveVault)).to.equal(65 * USDC);
    });
  });

  describe("budget spending", () => {
    it("pays the vendor directly when under the category cap", async () => {
      const adminBefore = await balance(adminToken);
      await spendBudget(vigilancia, 300);
      expect(await balance(vendorToken)).to.equal(300 * USDC);
      expect(await balance(operatingVault)).to.equal(350 * USDC);
      // Funds never pass through the admin's wallet.
      expect(await balance(adminToken)).to.equal(adminBefore);

      const e = await program.account.expense.fetch(
        pda(Buffer.from("expense"), community.toBuffer(), u64le(0))
      );
      expect(e.vendor.toBase58()).to.equal(vendor.publicKey.toBase58());
      expect(e.kind).to.have.property("budget");
      expect(e.category!.toBase58()).to.equal(vigilancia.toBase58());
    });

    it("rejects spending over the category cap", async () => {
      await expectError(() => spendBudget(vigilancia, 150), "BudgetCapExceeded");
    });

    it("requires a receipt", async () => {
      await expectError(() => spendBudget(limpieza, 10, { receipt: "  " }), "ReceiptRequired");
    });

    it("rejects spending by anyone other than the admin", async () => {
      await expectError(() => spendBudget(limpieza, 10, { signer: outsider }), "Unauthorized");
    });
  });

  describe("petty cash", () => {
    it("enforces the petty cash cap per period", async () => {
      await spendPetty(30);
      await expectError(() => spendPetty(25), "PettyCashCapExceeded");
      const c = await program.account.community.fetch(community);
      expect(c.pettyCashSpent.toNumber()).to.equal(30 * USDC);
    });
  });

  describe("new period", () => {
    it("advance_period resets petty cash and category counters", async () => {
      await program.methods
        .advancePeriod()
        .accountsPartial({ admin: admin.publicKey, community })
        .rpc();
      const c = await program.account.community.fetch(community);
      expect(c.currentPeriod).to.equal(2);
      expect(c.pettyCashSpent.toNumber()).to.equal(0);

      await spendPetty(25); // would have failed in period 1
      await spendBudget(vigilancia, 200); // counter reset lazily
      const cat = await program.account.budgetCategory.fetch(vigilancia);
      expect(cat.period).to.equal(2);
      expect(cat.spentThisPeriod.toNumber()).to.equal(200 * USDC);
    });

    it("rejects spending more than the vault holds", async () => {
      // Operating vault: 650 - 300 - 30 - 25 - 200 = 95
      expect(await balance(operatingVault)).to.equal(95 * USDC);
      await expectError(() => spendBudget(limpieza, 150), "InsufficientVaultFunds");
    });

    it("a unit can pay again in the new period", async () => {
      await payFee(0);
      const u = await program.account.unit.fetch(units[0]);
      expect(u.lastPaidPeriod).to.equal(2);
    });
  });

  let approvedProposal: PublicKey;
  let openBudgetProposal: PublicKey;

  describe("proposals", () => {
    let approved: PublicKey;

    it("one vote per unit", async () => {
      approved = await createProposal(50, 3600, { reserve: {} });
      await vote(approved, 0, true);
      await expectError(() => vote(approved, 0, false), "AlreadyVoted");
    });

    it("cannot execute without enough votes", async () => {
      await expectError(() => execute(approved, reserveVault), "ProposalNotApproved");
    });

    it("pays the vendor from the reserve once a majority approves", async () => {
      await vote(approved, 1, true); // 2 of 3 units = absolute majority
      const reserveBefore = await balance(reserveVault);
      const vendorBefore = await balance(vendorToken);

      // Must use the vault chosen in the proposal and the voted vendor.
      await expectError(() => execute(approved, operatingVault), "Unauthorized");
      await expectError(() => execute(approved, reserveVault, adminToken), "InvalidVendor");

      await execute(approved, reserveVault);
      approvedProposal = approved;
      expect(await balance(reserveVault)).to.equal(reserveBefore - 50 * USDC);
      expect(await balance(vendorToken)).to.equal(vendorBefore + 50 * USDC);

      const p = await program.account.proposal.fetch(approved);
      expect(p.executed).to.equal(true);
      const c = await program.account.community.fetch(community);
      const e = await program.account.expense.fetch(
        pda(Buffer.from("expense"), community.toBuffer(), u64le(c.expenseCount.subn(1)))
      );
      expect(e.kind).to.have.property("extraordinary");
      expect(e.amount.toNumber()).to.equal(50 * USDC);
    });

    it("cannot execute twice", async () => {
      await expectError(() => execute(approved, reserveVault), "ProposalAlreadyExecuted");
    });

    it("a rejected proposal cannot execute and voting closes at the deadline", async () => {
      const rejected = await createProposal(10, 3, { operating: {} });
      await vote(rejected, 0, false);
      await vote(rejected, 1, true);
      await sleep(5000);
      await expectError(() => vote(rejected, 2, true), "VotingClosed");
      // Quorum reached (2 of 3 >= 50%) but yes is not greater than no.
      await expectError(() => execute(rejected, operatingVault), "ProposalNotApproved");
    });
  });

  describe("budget proposals (residents vote on budget changes)", () => {
    it("raises a category cap only after a majority approves", async () => {
      const before = await program.account.community.fetch(community);
      const bp = await createBudgetProposal("Limpieza", false, 300);
      const stored = await program.account.budgetProposal.fetch(bp);
      expect(stored.oldCap.toNumber()).to.equal(200 * USDC);

      await voteBudget(bp, 0, true);
      await expectError(() => voteBudget(bp, 0, true), "AlreadyVoted");
      await expectError(() => executeBudget(bp, "Limpieza"), "ProposalNotApproved");

      await voteBudget(bp, 1, true);
      await executeBudget(bp, "Limpieza");
      const cat = await program.account.budgetCategory.fetch(limpieza);
      expect(cat.monthlyCap.toNumber()).to.equal(300 * USDC);
      const after = await program.account.community.fetch(community);
      expect(after.monthlyBudget.toNumber()).to.equal(before.monthlyBudget.toNumber() + 100 * USDC);
      await expectError(() => executeBudget(bp, "Limpieza"), "ProposalAlreadyExecuted");
    });

    it("creates a new category through a vote", async () => {
      const bp = await createBudgetProposal("Jardinería", false, 80);
      await voteBudget(bp, 0, true);
      await voteBudget(bp, 2, true);
      await executeBudget(bp, "Jardinería");
      const cat = await program.account.budgetCategory.fetch(categoryPda("Jardinería"));
      expect(cat.monthlyCap.toNumber()).to.equal(80 * USDC);
      const c = await program.account.community.fetch(community);
      expect(c.categoryCount).to.equal(3);
    });

    it("changes the petty cash cap through a vote", async () => {
      const bp = await createBudgetProposal("", true, 80);
      await voteBudget(bp, 1, true);
      await voteBudget(bp, 2, true);
      // A petty cash proposal cannot be applied as a category change.
      await expectError(() => executeBudget(bp, ""), "Unauthorized");
      await executePetty(bp);
      const c = await program.account.community.fetch(community);
      expect(c.pettyCashCap.toNumber()).to.equal(80 * USDC);
    });

    it("a rejected budget change is never applied", async () => {
      const bp = await createBudgetProposal("Vigilancia", false, 5_000);
      openBudgetProposal = bp;
      await voteBudget(bp, 0, false);
      await voteBudget(bp, 1, false);
      await expectError(() => executeBudget(bp, "Vigilancia"), "ProposalNotApproved");
      const cat = await program.account.budgetCategory.fetch(vigilancia);
      expect(cat.monthlyCap.toNumber()).to.equal(400 * USDC);
    });
  });

  describe("vote deposit refund", () => {
    const closeVote = (proposal: PublicKey, i: number, owner = residents[i].publicKey) =>
      program.methods
        .closeVoteRecord()
        .accountsPartial({
          closer: admin.publicKey, // anyone can close; the refund goes to the unit owner
          unit: units[i],
          proposal,
          voteRecord: pda(Buffer.from("vote"), proposal.toBuffer(), units[i].toBuffer()),
          owner,
        })
        .rpc();

    it("cannot close a vote while voting is still open", async () => {
      await expectError(() => closeVote(openBudgetProposal, 0), "VotingStillOpen");
    });

    it("the refund can only go to the unit owner", async () => {
      await expectError(() => closeVote(approvedProposal, 0, admin.publicKey), "Unauthorized");
    });

    it("returns the rent deposit to the voter after execution", async () => {
      const voteRecord = pda(Buffer.from("vote"), approvedProposal.toBuffer(), units[0].toBuffer());
      const rent = await conn.getBalance(voteRecord);
      expect(rent).to.be.greaterThan(0);
      const before = await conn.getBalance(residents[0].publicKey);
      await closeVote(approvedProposal, 0);
      expect(await conn.getBalance(residents[0].publicKey)).to.equal(before + rent);
      expect(await conn.getAccountInfo(voteRecord)).to.equal(null);
      // The proposal keeps its vote count.
      const p = await program.account.proposal.fetch(approvedProposal);
      expect(p.yesVotes).to.equal(2);
    });
  });
});
