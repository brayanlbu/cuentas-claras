/**
 * Seeds the "Residencias Los Samanes" demo building.
 *
 * Usage (from repo root):
 *   ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=keys/dev-wallet.json \
 *     npx ts-node scripts/seed.ts
 *
 * Optional: DEMO_RESIDENT_WALLET=<your Phantom pubkey> makes you the owner of
 * "Apto 3B" (an unpaid unit) so you can pay its fee and vote from the UI.
 *
 * Idempotent: every step checks whether the account already exists, so the
 * script can be re-run after an interruption. Demo keypairs are written to
 * keys/demo/ (gitignored). Public addresses go to scripts/demo-<cluster>.json.
 */
import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import {
  Connection,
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
import * as fs from "fs";
import * as path from "path";
import idl from "../target/idl/cuentas_claras.json";
import { CuentasClaras } from "../target/types/cuentas_claras";

const USDC = 1_000_000;
const usdc = (n: number) => new BN(Math.round(n * USDC));
const KEYS_DIR = path.join(__dirname, "..", "keys", "demo");

const COMMUNITY_NAME = "Residencias Los Samanes";
const UNITS: [string, number][] = [
  ["Apto 1A", 1800],
  ["Apto 1B", 1800],
  ["Apto 2A", 1700],
  ["Apto 2B", 1700],
  ["Apto 3A", 1500],
  ["Apto 3B", 1500],
];
const PAID = ["Apto 1A", "Apto 1B", "Apto 2A", "Apto 3A"];
const CATEGORIES: [string, number][] = [
  ["Vigilancia", 400],
  ["Limpieza", 200],
  ["Ascensor (mantenimiento)", 150],
  ["Electricidad áreas comunes", 120],
];
const VENDORS = {
  seguridad: "Seguridad Zuliana C.A.",
  limpieza: "Limpiezas del Lago",
  corpoelec: "Corpoelec",
  ferreteria: "Ferretería La Limpia",
  bombas: "Bombas Maracaibo C.A.",
};
type VendorKey = keyof typeof VENDORS;
const BUDGET_EXPENSES: [string, VendorKey, number, string, string][] = [
  ["Vigilancia", "seguridad", 350, "Servicio de vigilancia – noviembre", "/receipts/factura-vigilancia.svg"],
  ["Limpieza", "limpieza", 140, "Limpieza de áreas comunes", "/receipts/factura-limpieza.svg"],
  ["Electricidad áreas comunes", "corpoelec", 85, "Factura de electricidad áreas comunes", "/receipts/factura-electricidad.svg"],
];
const PETTY: [VendorKey, number, string, string] = [
  "ferreteria", 18.5, "Bombillos para el pasillo", "/receipts/recibo-caja-chica.svg",
];
const INITIAL_RESERVE = 1200;

function loadOrCreateKeypair(name: string): Keypair {
  fs.mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 });
  const file = path.join(KEYS_DIR, `${name}.json`);
  if (fs.existsSync(file)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  }
  const kp = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

const slug = (s: string) => s.toLowerCase().replace(/\s+/g, "-");

/**
 * Confirms transactions by polling getSignatureStatuses instead of a websocket
 * subscription (some networks/proxies block wss://). Covers Anchor and spl-token.
 */
function usePollingConfirmation(conn: Connection) {
  (conn as any).confirmTransaction = async (strategy: any) => {
    const signature: string = typeof strategy === "string" ? strategy : strategy.signature;
    for (let i = 0; i < 90; i++) {
      const { value } = await conn.getSignatureStatuses([signature]);
      const st = value[0];
      if (st?.err) throw new Error(`Transaction ${signature} failed: ${JSON.stringify(st.err)}`);
      if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) {
        return { context: { slot: st.slot }, value: { err: null } };
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(`Transaction ${signature} not confirmed after 90s`);
  };
}

async function main() {
  const provider = anchor.AnchorProvider.env();
  usePollingConfirmation(provider.connection);
  anchor.setProvider(provider);
  const program = new Program<CuentasClaras>(idl as CuentasClaras, provider);
  const conn: Connection = provider.connection;
  const admin = (provider.wallet as anchor.Wallet).payer;
  const pid = program.programId;
  const cluster = conn.rpcEndpoint.includes("devnet") ? "devnet" : "localnet";
  const pda = (...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, pid)[0];
  const exists = async (k: PublicKey) => (await conn.getAccountInfo(k)) !== null;
  const log = (m: string) => console.log(`• ${m}`);

  console.log(`Cluster: ${conn.rpcEndpoint}\nAdmin:   ${admin.publicKey.toBase58()}\n`);

  // --- Wallets -------------------------------------------------------------
  const demoResident = process.env.DEMO_RESIDENT_WALLET
    ? new PublicKey(process.env.DEMO_RESIDENT_WALLET)
    : null;
  const residents = new Map<string, Keypair>();
  for (const [label] of UNITS) residents.set(label, loadOrCreateKeypair(`resident-${slug(label)}`));
  const vendors = Object.fromEntries(
    Object.keys(VENDORS).map((k) => [k, loadOrCreateKeypair(`vendor-${k}`)])
  ) as Record<VendorKey, Keypair>;
  const ownerOf = (label: string) =>
    label === "Apto 3B" && demoResident ? demoResident : residents.get(label)!.publicKey;

  // Small SOL top-up so residents can sign fee payments and votes.
  const topUp = new Transaction();
  for (const kp of residents.values()) {
    if ((await conn.getBalance(kp.publicKey)) < 0.01 * LAMPORTS_PER_SOL) {
      topUp.add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: kp.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL }));
    }
  }
  if (topUp.instructions.length) {
    await provider.sendAndConfirm(topUp);
    log(`Funded ${topUp.instructions.length} resident wallets with 0.02 SOL`);
  }

  // --- Mock USDC -------------------------------------------------------------
  const mintFile = path.join(KEYS_DIR, "mint.json");
  const mintKp = loadOrCreateKeypair("mint");
  let mint = mintKp.publicKey;
  if (!(await exists(mint))) {
    mint = await createMint(conn, admin, admin.publicKey, null, 6, mintKp);
    log(`Created mock USDC mint ${mint.toBase58()}`);
  }
  void mintFile;
  const ata = async (owner: PublicKey) =>
    (await getOrCreateAssociatedTokenAccount(conn, admin, mint, owner, true)).address;
  const fundUsdc = async (owner: PublicKey, amount: number) => {
    const a = await ata(owner);
    const acc = await getAccount(conn, a);
    if (Number(acc.amount) < amount * USDC) {
      await mintTo(conn, admin, mint, a, admin, amount * USDC);
    }
    return a;
  };
  for (const [label] of UNITS) await fundUsdc(ownerOf(label), 500);
  log("Residents hold mock USDC");

  // --- Community -------------------------------------------------------------
  const community = pda(Buffer.from("community"), admin.publicKey.toBuffer(), Buffer.from(COMMUNITY_NAME));
  const operatingVault = pda(Buffer.from("operating"), community.toBuffer());
  const reserveVault = pda(Buffer.from("reserve"), community.toBuffer());
  if (!(await exists(community))) {
    await program.methods
      .createCommunity(COMMUNITY_NAME, 5000, 1000, usdc(50))
      .accountsPartial({ admin: admin.publicKey, community, mint, operatingVault, reserveVault, tokenProgram: TOKEN_PROGRAM_ID })
      .rpc();
    log(`Created community "${COMMUNITY_NAME}"`);
    // Existing reserve fund moved into the on-chain vault (anyone can deposit).
    await mintTo(conn, admin, mint, reserveVault, admin, INITIAL_RESERVE * USDC);
    log(`Deposited initial reserve fund $${INITIAL_RESERVE}`);
  }
  const fetchCommunity = () => program.account.community.fetch(community);

  // --- Categories ------------------------------------------------------------
  const categoryPda = (n: string) => pda(Buffer.from("category"), community.toBuffer(), Buffer.from(n));
  for (const [n, cap] of CATEGORIES) {
    if (!(await exists(categoryPda(n)))) {
      await program.methods
        .setBudgetCategory(n, usdc(cap))
        .accountsPartial({ admin: admin.publicKey, community, category: categoryPda(n) })
        .rpc();
      log(`Category ${n}: $${cap}`);
    }
  }

  // --- Units -----------------------------------------------------------------
  const unitPda = (l: string) => pda(Buffer.from("unit"), community.toBuffer(), Buffer.from(l));
  for (const [label, bps] of UNITS) {
    if (!(await exists(unitPda(label)))) {
      await program.methods
        .addUnit(label, ownerOf(label), bps)
        .accountsPartial({ admin: admin.publicKey, community, unit: unitPda(label) })
        .rpc();
      log(`Unit ${label} (${bps / 100}%)`);
    }
  }

  // --- Fees (4 of 6 paid) -----------------------------------------------------
  const c0 = await fetchCommunity();
  for (const label of PAID) {
    const unit = await program.account.unit.fetch(unitPda(label));
    if (unit.lastPaidPeriod >= c0.currentPeriod) continue;
    const kp = residents.get(label)!;
    if (!kp.publicKey.equals(unit.owner)) continue; // demo wallet pays from the UI
    await program.methods
      .payFee()
      .accountsPartial({
        owner: kp.publicKey, community, unit: unitPda(label), mint,
        ownerToken: await ata(kp.publicKey), operatingVault, reserveVault, tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([kp])
      .rpc();
    log(`${label} paid its fee`);
  }

  // --- Expenses -----------------------------------------------------------------
  const expensePda = (i: BN) => pda(Buffer.from("expense"), community.toBuffer(), i.toArrayLike(Buffer, "le", 8));
  let c = await fetchCommunity();
  // Skip expenses that were already recorded in a previous run (by description).
  const recorded = new Set<string>();
  for (let i = 0; i < c.expenseCount.toNumber(); i++) {
    recorded.add((await program.account.expense.fetch(expensePda(new BN(i)))).description);
  }
  for (const [cat, v, amount, description, receipt] of BUDGET_EXPENSES) {
    if (recorded.has(description)) continue;
    c = await fetchCommunity();
    await program.methods
      .spendFromBudget(usdc(amount), description, receipt)
      .accountsPartial({
        admin: admin.publicKey, community, category: categoryPda(cat), mint, operatingVault,
        vendorToken: await ata(vendors[v].publicKey), expense: expensePda(c.expenseCount), tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
    log(`Expense ${cat}: $${amount} → ${VENDORS[v]}`);
  }
  {
    const [v, amount, description, receipt] = PETTY;
    if (!recorded.has(description)) {
      c = await fetchCommunity();
      await program.methods
        .spendPettyCash(usdc(amount), description, receipt)
        .accountsPartial({
          admin: admin.publicKey, community, mint, operatingVault,
          vendorToken: await ata(vendors[v].publicKey), expense: expensePda(c.expenseCount), tokenProgram: TOKEN_PROGRAM_ID,
        })
        .rpc();
      log(`Petty cash: $${amount} → ${VENDORS[v]}`);
    }
  }

  // --- Proposal with 2 yes votes ------------------------------------------------------
  const proposalPda = (i: number) => pda(Buffer.from("proposal"), community.toBuffer(), new BN(i).toArrayLike(Buffer, "le", 4));
  c = await fetchCommunity();
  const proposal = proposalPda(0);
  if (c.proposalCount === 0) {
    await program.methods
      .createProposal(
        "Reparar bomba de agua", usdc(300), vendors.bombas.publicKey, "/receipts/cotizacion-bomba.svg",
        new BN(Math.floor(Date.now() / 1000) + 7 * 24 * 3600), { reserve: {} }
      )
      .accountsPartial({ admin: admin.publicKey, community, proposal })
      .rpc();
    log('Proposal "Reparar bomba de agua" ($300 from reserve)');
  }
  for (const label of ["Apto 1A", "Apto 1B"]) {
    const kp = residents.get(label)!;
    const voteRecord = pda(Buffer.from("vote"), proposal.toBuffer(), unitPda(label).toBuffer());
    if (await exists(voteRecord)) continue;
    await program.methods
      .vote(true)
      .accountsPartial({ owner: kp.publicKey, community, unit: unitPda(label), proposal, voteRecord })
      .signers([kp])
      .rpc();
    log(`${label} voted yes`);
  }

  // --- Budget proposal: raise Vigilancia to $450 (1 yes vote) -----------------------
  const budgetProposalPda = (i: number) =>
    pda(Buffer.from("budget_proposal"), community.toBuffer(), new BN(i).toArrayLike(Buffer, "le", 4));
  c = await fetchCommunity();
  const budgetProposal = budgetProposalPda(1);
  if (c.proposalCount === 1) {
    await program.methods
      .createBudgetProposal("Vigilancia", false, usdc(450), new BN(Math.floor(Date.now() / 1000) + 5 * 24 * 3600))
      .accountsPartial({ admin: admin.publicKey, community, category: categoryPda("Vigilancia"), budgetProposal })
      .rpc();
    log('Budget proposal "Vigilancia $400 → $450"');
  }
  {
    const kp = residents.get("Apto 1A")!;
    const voteRecord = pda(Buffer.from("vote"), budgetProposal.toBuffer(), unitPda("Apto 1A").toBuffer());
    if ((await exists(budgetProposal)) && !(await exists(voteRecord))) {
      await program.methods
        .voteBudget(true)
        .accountsPartial({ owner: kp.publicKey, community, unit: unitPda("Apto 1A"), budgetProposal, voteRecord })
        .signers([kp])
        .rpc();
      log("Apto 1A voted yes on the budget proposal");
    }
  }

  // --- Output ----------------------------------------------------------------------
  c = await fetchCommunity();
  const vault = async (k: PublicKey) => Number((await getAccount(conn, k)).amount) / USDC;
  const demo = {
    cluster,
    programId: pid.toBase58(),
    community: community.toBase58(),
    admin: admin.publicKey.toBase58(),
    mint: mint.toBase58(),
    operatingVault: operatingVault.toBase58(),
    reserveVault: reserveVault.toBase58(),
    vendors: Object.fromEntries(
      (Object.keys(VENDORS) as VendorKey[]).map((k) => [vendors[k].publicKey.toBase58(), VENDORS[k]])
    ),
    residents: Object.fromEntries(UNITS.map(([l]) => [l, ownerOf(l).toBase58()])),
  };
  const out = path.join(__dirname, `demo-${cluster}.json`);
  fs.writeFileSync(out, JSON.stringify(demo, null, 2) + "\n");
  // The frontend reads vendor names and addresses from here.
  const appOut = path.join(__dirname, "..", "app", "src", "lib", `demo-${cluster}.json`);
  fs.writeFileSync(appOut, JSON.stringify(demo, null, 2) + "\n");

  console.log(`
Done ✅
  Program ID:      ${demo.programId}
  Community:       ${demo.community}
  Mock USDC mint:  ${demo.mint}
  Operating vault: $${(await vault(operatingVault)).toFixed(2)}
  Reserve vault:   $${(await vault(reserveVault)).toFixed(2)}
  Units: ${c.unitCount}  Categories: ${c.categoryCount}  Expenses: ${c.expenseCount}  Proposals: ${c.proposalCount}
  Public addresses written to ${path.relative(process.cwd(), out)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
