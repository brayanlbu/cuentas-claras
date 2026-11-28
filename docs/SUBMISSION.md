# Cuentas Claras — Submission draft (Dev3pack Solana Hackathon)

Ready-to-paste answers for the submission form. Fill the `TODO` links before submitting.
Deadline: **Sun Nov 29, 07:00 UTC = Sat Nov 28, 03:00 AM Caracas.** Target: Sat 21:00–22:00 Caracas.

---

## Form fields

**Project name**
Cuentas Claras

**One-liner** (120 / 120 characters)
Cuentas claras para tu condominio: cada cuota y cada gasto on-chain, aprobado por vecinos y pagado directo al proveedor.

**Partner track**
Best App Overall on Solana
_(Alternative: DeFi — stablecoin treasury with program-enforced spending rules.)_

**Category**
Consumer / Payments (community finance, stablecoins). If the form has fixed options, pick the closest to "Consumer app" or "Payments".

**Vibecoded with NoahAI?**
No. Built with Claude Code.

**Built during the hackathon?**
Yes.

**Smart Contract / Program Address (devnet)**
`HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym`
https://explorer.solana.com/address/HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym?cluster=devnet

**Description** (294 words, limit 300)

> In Venezuela and across Latin America, condominium residents pay a monthly fee and receive a paper "recibo" with a few totals. Nobody sees the invoices, and administrators can overspend or keep the money. Residents only find out when the water pump breaks and there is "no money" for the repair.
>
> Cuentas Claras moves the building's money into two on-chain vaults (operating and reserve) owned by a program PDA, not by the administrator. The Anchor program computes each apartment's fee from its aliquot and the approved budget, splits it automatically into the operating vault and a reserve-fund surcharge, and only releases money under three rules: monthly caps per budget category, a petty-cash limit, and resident votes for extraordinary expenses. Every payment goes directly from the vault to the vendor's token account and creates a public Expense record with its invoice link. For voted proposals, the program checks that the receiving account belongs to the vendor the residents approved. The rules themselves are protected too: after setup, the admin cannot raise a cap. Any budget change is a proposal the residents must approve.
>
> The web app has three views. "Recibo del mes" is a public, mobile-first monthly statement anyone can open without a wallet: balances, who paid and who is late, spending bars against each cap, every expense with "Ver factura" and Solana Explorer links, and open proposals. "Vecino" lets a resident pay the fee with Phantom and vote. "Administración" registers expenses and shows the program's rejection in plain Spanish when a payment would exceed the budget.
>
> Built solo during the hackathon with Anchor 1.2.2, Next.js and a mock USDC mint on devnet. Fourteen instructions, eighteen custom errors and 26 passing tests covering fee splits, cap enforcement, budget votes, double payments, double voting and vendor checks.

**Tech stack**
Solana (devnet) · Anchor 1.2.2 (Rust) · SPL Token (mock USDC, 6 decimals) · Next.js (App Router) · React · TypeScript · Tailwind CSS · Solana Wallet Adapter (Phantom) · Anchor TS client · Vercel

**Images**
`app/screenshots-dev/recibo-mobile.png`, `recibo-desktop.png`, `vecino-mobile.png`, `admin-desktop.png` (replace with screenshots taken against live devnet data before submitting).

**Links**
- Repo: https://github.com/brayanlbu/cuentas-claras
- Live demo: https://cuentas-claras-xi-mocha.vercel.app
- Demo video: TODO (YouTube / Loom URL)

---

## Demo video script (2–3 min)

**State before recording** (seed run on devnet with `DEMO_RESIDENT_WALLET` = Brayan's Phantom, so Phantom owns *Apto 3B*):

- Budget $870 + petty cash $50 = $920/month. 4 of 6 units paid; *Apto 2B* and *Apto 3B* pending.
- Vigilancia: $350 of $400 spent. Operating vault ≈ $32.10. Reserve ≈ $1,262.56.
- Proposal "Reparar bomba de agua", $300 from the reserve, **2 of 6 yes votes** (1A, 1B). Absolute majority needs `yes > 6/2`, i.e. **4 yes votes**, so the video shows **2 more residents voting** (3B + one more) before executing.
- For the 4th vote, import a second demo resident (e.g. *Apto 2A*, `keys/demo/resident-apto-2a.json`) into Phantom as a second account **off camera**. Never show a private key or the `keys/` folder on screen.
- Have the admin wallet (`keys/dev-wallet.json`) as a third Phantom account, also imported off camera.
- Check the exact amounts on screen after seeding; the numbers below assume the seed ran unchanged.

| Time | Shot (screen) | Voice-over (Spanish) |
|---|---|---|
| 0:00–0:20 | Title card, then a photo/mock of a paper condo receipt with only totals. | "En Venezuela pagamos el condominio todos los meses y recibimos un papel con tres números. Nadie ve las facturas, y si la administración gasta de más o se queda con la plata, nos enteramos cuando se daña la bomba y 'no hay fondos'." |
| 0:20–0:50 | `/` **Recibo del mes**, no wallet connected. Scroll slowly: building name and month, operating + reserve cards, *Ingresos* (4 *Pagado*, 2 *Pendiente*), *Gastos por categoría* bars, *Detalle de gastos*; click "Ver factura" and "Ver en Solana Explorer" once. | "Esto es Cuentas Claras. El mismo recibo de siempre, pero cada cuota y cada gasto vive en Solana. Cualquiera lo puede abrir, sin wallet. Aquí ves quién pagó, cuánto se gastó en cada categoría contra su límite, y la factura de cada pago, verificable en el explorador." |
| 0:50–1:15 | Connect Phantom (Apto 3B) → `/vecino`. Show fee breakdown $138.00 + $13.80 reserve = $151.80. Click **"Pagar cuota"**, approve in Phantom, success toast. Back on `/`: 3B now *Pagado*, reserve card went up. | "Soy vecino del 3B. El programa calcula mi cuota según mi alícuota y el presupuesto aprobado, y un diez por ciento va automáticamente al fondo de reserva. Pago con USDC desde Phantom, y el dinero va a una bóveda que la administradora no controla." |
| 1:15–1:35 | Switch Phantom to the admin account → `/admin` → *Registrar gasto*: Vigilancia, vendor Seguridad Zuliana, **$40**, receipt URL. Submit, success; Vigilancia bar at $390 / $400. | "Ahora soy la administradora. Pago la vigilancia: cuarenta dólares, dentro del presupuesto. El pago sale de la bóveda directo al proveedor; nunca pasa por mi wallet." |
| 1:35–1:55 | Same form: Vigilancia, **$60** more. Submit → friendly error: *"Este gasto supera el presupuesto de Vigilancia para este mes."* | "¿Y si intento gastar más de lo aprobado? El programa lo rechaza. No es una regla de la app: es Solana la que dice que no." |
| 1:55–2:30 | Switch Phantom to Apto 3B → `/vecino` → proposal "Reparar bomba de agua" ($300, from the reserve), open the quote, click **Aprobar** (3 of 6). Switch to Apto 2A → **Aprobar** (4 of 6, majority). | "Para gastos extraordinarios, como reparar la bomba de agua, deciden los vecinos. Cada apartamento tiene un voto, y el programa no permite votar dos veces. Con cuatro de seis votos ya hay mayoría absoluta." |
| 2:30–2:45 | `/admin` → *Propuestas* → **"Ejecutar y pagar"**. Then `/` → *Detalle de gastos* shows the *Extraordinario* expense paid to Bombas Maracaibo; reserve card down by $300; click "Ver en Solana Explorer". | "Se ejecuta la propuesta y los 300 dólares salen del fondo de reserva directo a Bombas Maracaibo, el proveedor que votaron los vecinos. Queda registrado para siempre." |
| 2:45–3:00 | Back to the Recibo hero, then end card: logo, program ID, repo URL. | "Cuentas Claras: el mismo recibo de condominio de siempre, pero ahora nadie puede inventarlo." |
