# Product Requirements Document (PRD): Next-Gen Furniture & Appliance Rental Platform

---

## 1. Executive Summary & Vision

### 1.1 Problem Statement
Urban renters, students, and young professionals in metro cities frequently relocate and want well-furnished homes without heavy upfront capital expenditure or resale hassle. While platforms like **RentoMojo** and **Furlenco** pioneered furniture/appliance rentals in India, customers consistently face five major friction points:
1. **Opaque Pricing & Hidden Fees:** Surprise charges during checkout, relocation, or return (e.g., labor/handling fees hidden in fine print).
2. **Product Quality & Refurbishment Uncertainty:** Receiving worn-out, scratched, or faulty items that look nothing like catalog photos.
3. **Rigid Lock-ins & High Exit Penalties:** Punitive early-closure fees when users unexpectedly relocate or change jobs.
4. **Slow Deposit Refunds & Billing Disputes:** Delays in security deposit refunds and continued billing until warehouse pickup is processed.
5. **High-Friction KYC & Support:** Manual document verification delays and bot-loop customer support.

### 1.2 Product Vision
Build a **trust-first, flexible furniture and appliance rental platform** that combines **RentoMojo's granular catalog & tenure flexibility** with **Furlenco's curated aesthetic bundles**, while differentiating through **zero-hidden-fee pricing, instant digital KYC, verified item-condition transparency, and smart room-fit tools**.

### 1.3 Target Personas
| Persona | Needs | Primary Pain Point |
| :--- | :--- | :--- |
| **Young Professional / Migrant** | Fast 1BHK/studio setup, flexible 6–12 month tenure, easy relocation | Moving cities mid-lease, high exit penalties |
| **Student / Co-living Renter** | Budget-friendly essentials (bed, study desk, fridge), split-cost options | High security deposits, upfront cash crunch |
| **Young Family** | Aesthetic living/dining sets, reliable appliances, upgrade/swap as needs grow | Faulty appliances, slow repair turnaround |

---

## 2. Competitive Benchmark: RentoMojo vs. Furlenco

| Dimension | RentoMojo | Furlenco | Our Opportunity |
| :--- | :--- | :--- | :--- |
| **Catalog & Variety** | Broad (furniture, appliances, electronics, fitness) | Design-led, proprietary matching furniture sets | Curated aesthetic sets + modular add-ons |
| **Pricing Model** | Item-wise RMI + Room Packages; tenure-based discounts (3–36 mos) | Tiered **UNLMTD** bundles (Essential, Lite, Premium, Luxury) | Transparent all-in monthly price + flexible mix-and-match |
| **Ownership / Exit** | Pure rental (extend, return, or swap) | Rental + Buy with Assured Sell-Back (~40%) | **Rent-to-Own Credit** (portion of rent converts to buyout) |
| **Discovery UX** | Strong utility filters (tenure, room, availability) | Lifestyle-forward visuals, weaker granular filtering | Combine visual room inspiration with fast utility filters |
| **Key Weaknesses** | 3rd-party delivery delays, inconsistent item condition, support friction | Rigid package rules, high early-exit penalties, deposit disputes | Guaranteed SLA, pre-delivery QC photos, instant deposit release |

---

## 3. Feature Strategy Matrix (Add / Remove / Improve / New)

### 3.1 Features to ADD (Adopt from RentoMojo & Furlenco)
- **City-Specific Inventory & Availability Check:** Pincode/city selector upfront so users only see in-stock items deliverable to their area.
- **Dynamic Tenure Pricing Slider:** Interactive 3, 6, 12, 18, 24-month selector showing exact monthly rent savings for longer tenures (like RentoMojo).
- **Curated Room & BHK Bundles:** Pre-styled packages (e.g., *Studio Starter*, *1 BHK WFH Setup*, *2 BHK Family*) with bundled discounts (inspired by Furlenco UNLMTD & RentoMojo packages).
- **Swap / Upgrade Path:** Ability to swap or upgrade items after a defined minimum period (e.g., 6 months) without restarting from scratch.
- **Free Maintenance & Relocation:** Included routine appliance servicing and intra-city relocation support.

### 3.2 Features to REMOVE / AVOID (Cut Complexity & Trust Killers)
- **Opaque "Starting At" & Hidden Checkout Fees:** Remove surprise handling, gate-pass, or mandatory maintenance add-ons at the last payment step. Show **All-Inclusive Monthly Rent** (Rent + GST + Care) upfront.
- **Complex Early-Closure Penalty Formulas:** Remove confusing, punitive exit math. Replace with a simple, flat, upfront-disclosed early-exit fee or **Free Job-Relocation Exit** (with proof).
- **Manual Document Upload Loops for KYC:** Remove slow back-and-forth email/manual KYC checks for standard orders.
- **Bot-Only Support Walls:** Remove dead-end chatbot loops for active subscribers; provide direct ticket escalation with SLA timers.
- **Over-bloated Non-Core Categories (for MVP):** Skip fitness equipment, bikes, or niche electronics initially—focus 100% on high-demand **Furniture + Core Home Appliances** (Bed, Mattress, Sofa, Work Desk, Fridge, Washing Machine, AC, TV).

### 3.3 Existing Features to IMPROVE (Do Better Than Competitors)
| Existing Feature | Current Competitor Flaw | Our Improved Version |
| :--- | :--- | :--- |
| **Security Deposit** | High upfront deposit + weeks-long refund delays | **Zero/Low-Deposit via Credit/KYC Score** + **Instant Automated Refund** at doorstep pickup QC |
| **Delivery & Installation** | Missed 3–5 day promises, uncoordinated 3rd-party teams | **Live Slot Picker + Real-Time Van Tracking** + ₹500/day SLA credit if delayed beyond committed slot |
| **KYC Verification** | Slow post-payment manual approval delaying delivery | **Instant DigiLocker / Aadhaar e-KYC + UPI Autopay** completed in < 2 minutes before slot lock |
| **Billing Stoppage on Return** | Rent keeps accruing until warehouse processes pickup | **Billing freezes the moment pickup is scheduled/confirmed**; prorated final invoice |
| **Relocation Perk** | "Free relocation" excludes labor/carpentry in fine print | **Transparent Relocation Calculator** upfront: 1 free shift/year (including dismantling & reassembly) |

### 3.4 NEW / Differentiator Features (Unique Value Props)
1. **Pre-Delivery "Exact Item" Condition Passport:**
   - Before dispatch, warehouse uploads 3–4 timestamped photos/videos of the *actual* refurbished unit assigned to the user, plus a **Condition Grade** (e.g., *Mint*, *Gently Used*).
   - At delivery, user & technician jointly verify against the passport—eliminating return-time blame for pre-existing scratches.
2. **AR / Room-Dimension Fit Checker:**
   - Web/mobile **AR preview** or simple **Room Size Input** (e.g., "My bedroom is 10x12 ft") that warns users if a Queen bed + wardrobe won't leave walking space or fit through standard apartment doors/elevators.
3. **Rent-to-Own Equity Wallet:**
   - Every month of rent builds **20–30% Ownership Credits** toward that item. At month 12 or 18, users can pay the remaining depreciated balance to own it outright—solving the "sunk cost" hesitation of renting.
4. **Pause / Vacation Mode (for Students & Travelers):**
   - Allow users traveling for 1–3 months to **pause/sub-rent or store** their items at a 50% reduced rate instead of cancelling and paying exit penalties.
5. **Split-Bill Mode for Flatmates:**
   - Shared apartments can split a single 2BHK/3BHK rental subscription across 2–3 flatmate accounts (each pays their share via UPI Autopay) with clear individual liability.
6. **48-Hour Faulty Appliance Replacement Guarantee:**
   - If an appliance (AC, fridge, washer) breaks down and isn't fixed within 48 hours, rent pauses automatically until repaired/replaced.

---

## 4. Detailed Functional Requirements

### 4.1 Discovery & Catalog (Web & Mobile)
- **FR-1.1 City & Pincode Gate:** Auto-detect or select city/pincode on landing; dynamically filter inventory, delivery ETA, and pricing.
- **FR-1.2 Dual Browsing Mode:**
  - *Shop by Room / Lifestyle* (Visual cards like Furlenco).
  - *Shop by Item + Granular Filters* (Category, Monthly Budget, Tenure, Condition Grade, Dimensions, Availability like RentoMojo).
- **FR-1.3 Package Customizer:** Users selecting a BHK bundle can swap individual items (e.g., upgrade Queen bed to King, remove microwave) with real-time price recalculation.
- **FR-1.4 Dimension & Doorway Fit Alert:** Product pages display exact L×W×H, minimum elevator/doorway clearance, and optional AR view.

### 4.2 Cart, Pricing & Checkout
- **FR-2.1 Transparent Price Breakdown:** Itemized view showing Monthly Rent, GST, Care/Damage Waiver (optional or included), Delivery/Installation (₹0), and Refundable Deposit (or ₹0 with e-KYC).
- **FR-2.2 Instant KYC & Eligibility Check:**
  - Integration with **DigiLocker / Aadhaar XML / PAN** + selfie liveness check.
  - Automated risk tiering: High-trust users get **Zero Deposit**; medium-trust users pay 1-month refundable deposit.
- **FR-2.3 Autopay & Payment:** Support UPI Autopay, e-Mandate (NACH), Credit/Debit Cards, and Split-Bill invites for flatmates.
- **FR-2.4 Delivery Slot Booking:** Interactive calendar showing 2-hour or half-day delivery + installation windows post-KYC approval.

### 4.3 Post-Order & Subscription Lifecycle
- **FR-3.1 Condition Passport & Digital Handover:**
  - Pre-dispatch warehouse photos visible in-app.
  - Delivery technician & customer both sign off on a digital checklist (with photo upload) on delivery day.
- **FR-3.2 Self-Serve Subscription Dashboard:**
  - View active items, next billing date, accumulated Rent-to-Own credits, and tenure progress.
  - One-click actions: **Extend Tenure**, **Swap/Upgrade**, **Request Repair**, **Schedule Relocation**, **Buy Out**, or **Schedule Return**.
- **FR-3.3 Instant Deposit Refund Flow:**
  - Technician completes return QC checklist at customer's doorstep using the original Condition Passport as baseline.
  - Deposit refund triggers automatically via UPI/source account within **24 hours** of pickup sign-off.

### 4.4 Operations & Admin Portal (Internal)
- **FR-4.1 Asset Serialization & Refurbishment Tracking:** Every physical item has a QR/RFID tag tracking refurbishment history, condition grade, and maintenance logs.
- **FR-4.2 Dispatch & SLA Monitor:** Automated alerts for orders approaching delivery SLA or repair tickets exceeding 24/48 hours.
- **FR-4.3 Dynamic Pricing & Inventory Engine:** Adjust bundle discounts and tenure pricing based on warehouse utilization and city demand.

---

## 5. Core User Flow

```mermaid
flowchart LR
    A["Select City & Pincode"] --> B["Browse Items or BHK Bundles"]
    B --> C["Check Dimensions / AR Fit & Tenure"]
    C --> D["Checkout: Transparent Breakdown"]
    D --> E["Instant e-KYC & UPI Autopay (< 2 min)"]
    E --> F["Pick Delivery & Installation Slot"]
    F --> G["View Pre-Dispatch Condition Passport"]
    G --> H["Delivery + Joint Digital Sign-Off"]
    H --> I["Active Subscription: Swap / Repair / Rent-to-Own"]
    I --> J["Doorstep Return QC -> Instant Deposit Refund"]
```
