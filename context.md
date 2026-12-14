# The Coffee House — Product Context

## 1. Product Overview

**Product Name:** The Coffee House

**Product Category:** Cafe Management and Digital Ordering Platform

**Product Vision:** One Platform. Complete Cafe Operations.

The Coffee House is a web-based platform designed to simplify and centralize cafe operations.

It connects cafe owners, waiters, kitchen staff, and customers through one application.

The goal is to replace disconnected manual processes with a centralized digital workflow for ordering, kitchen operations, billing, payments, and cafe management.

The Coffee House is intended to become a real product that can be used by operating cafes, not just a portfolio project.

## 2. Business Problem

Many small and medium-sized cafes manage their daily operations through a combination of:

- Printed or handwritten menus.
- Verbal customer orders.
- Manual communication between waiters and kitchen staff.
- Handwritten order records.
- Manual billing and payment records.
- Manual tracking of item availability.

These processes can create operational delays, communication mistakes, billing inconsistencies, and difficulty tracking business performance.

The Coffee House aims to solve these problems through a connected digital platform.

## 3. Target Users and Roles

The initial version is designed for small and medium-sized cafes.

The system will have three authenticated staff roles and one public customer experience.

### 3.1 Cafe Owner — OWNER

The cafe owner is the primary administrator and decision-maker.

The owner manages both cafe administration and cashier operations.

Responsibilities:

- Manage cafe operations.
- Manage menu categories and items.
- Manage prices and item availability.
- Manage tables and QR codes.
- View and manage all orders.
- Create counter/POS orders.
- Generate bills.
- Record cash and UPI payments.
- Manage staff accounts.
- View sales and payment history.
- Access business reports.
- Manage cafe settings.

There is no separate Manager or Cashier role in the initial version.

### 3.2 Waiter — WAITER

Waiters handle customer service and table operations.

Responsibilities:

- Log in securely.
- View table information.
- View table availability.
- Create dine-in orders.
- Create takeaway orders.
- Add menu items and customizations.
- Submit orders to the kitchen.
- Track order preparation.
- View ready orders.
- Mark orders as served.

### 3.3 Kitchen Staff — KITCHEN

Kitchen staff handle food and beverage preparation.

Responsibilities:

- Log in securely.
- View incoming orders.
- Accept orders.
- View order items and quantities.
- Read special instructions.
- Update preparation status.
- Mark orders as ready.

Kitchen staff should only access the operational functionality needed for kitchen work.

### 3.4 Customer — PUBLIC USER

Customers do not need a registered account for basic ordering.

Responsibilities:

- Browse the cafe website.
- Open the digital menu.
- Scan a table QR code.
- View item details and prices.
- Select items and customizations.
- Add items to the cart.
- Place orders.
- View order confirmation and status.
- Make online payments when supported.

Customer registration, customer profiles, and loyalty accounts can be considered future features.

### Initial Role Structure

```ts
type StaffRole =
  | "OWNER"
  | "WAITER"
  | "KITCHEN";
```

Customers are treated as public users, not mandatory authenticated staff accounts.

Authorization must be enforced on the backend, not only through frontend navigation.

## 4. Product Modules

### 4.1 Public Cafe Website

A customer-facing website for the cafe.

Features:

- Homepage.
- About section.
- Digital menu.
- Food and beverage categories.
- Product details.
- Gallery.
- Contact information.
- Opening hours.
- Offers and announcements.

Reservations may be introduced in a future version.

### 4.2 Digital Menu and QR Ordering

Customers scan a QR code associated with a cafe table.

The system should:

1. Resolve the cafe and table.
2. Display the digital menu.
3. Show available items and prices.
4. Allow item customization.
5. Support variants and add-ons.
6. Allow special instructions.
7. Provide a cart.
8. Validate the order on the backend.
9. Confirm the order.
10. Display order progress.

Customers should be able to order without mandatory registration.

Item availability and prices must always be validated by the backend.

### 4.3 Waiter Management

Waiters should have a dedicated interface for daily cafe operations.

Features:

- Staff login.
- Table overview.
- Table availability.
- Create dine-in orders.
- Create takeaway orders.
- Add and remove items before submission.
- Add special instructions.
- Send orders to the kitchen.
- Track order status.
- Mark orders as served.

### 4.4 Kitchen Display System (KDS)

Kitchen staff should have a dedicated operational interface.

Features:

- Live incoming orders.
- Accept orders.
- View item quantities.
- View customer instructions.
- Update preparation status.
- Mark orders as ready.
- Track order timing.

The interface should be readable on a tablet or large kitchen display and easy to operate using touch controls.

### 4.5 POS and Billing

POS and billing are part of the Cafe Owner dashboard.

A separate Cashier role is not required in the initial version.

Features:

- Create counter orders.
- View active orders.
- Generate bills.
- Calculate taxes.
- Apply authorized discounts.
- Record cash payments.
- Record UPI payments.
- Support online payments when integrated.
- Support partial payments.
- Support split payments.
- Generate receipts.
- View payment history.
- Record refunds.

The owner should be able to handle both management and cashier operations from one account.

### 4.6 Menu Management

The owner should be able to manage:

- Menu categories.
- Menu items.
- Item images.
- Descriptions.
- Prices.
- Variants.
- Add-ons.
- Item availability.

### 4.7 Table Management

The owner should be able to:

- Create tables.
- Update table names and numbers.
- Set table capacity.
- View table status.
- Generate table QR codes.
- Revoke or regenerate QR tokens.

QR codes must use secure tokens rather than exposing database IDs as authorization.

### 4.8 Staff Management

The owner manages staff accounts.

Initial staff roles:

- OWNER
- WAITER
- KITCHEN

Features:

- Create staff accounts.
- Assign staff roles.
- Update staff information.
- Activate or deactivate staff accounts.
- Control access according to assigned roles.

Only the owner should have access to staff administration.

### 4.9 Owner Dashboard and Reports

The owner dashboard should provide a complete overview of cafe operations.

Features:

- Daily sales.
- Monthly sales.
- Total orders.
- Active orders.
- Payment summaries.
- Popular menu items.
- Order history.
- Operational overview.
- Business reports.

The dashboard should prioritize useful information instead of unnecessary charts and statistics.

## 5. Core Business Workflows

### Workflow A: Customer QR Ordering

Customer scans table QR → Digital menu opens → Customer selects items → Customer customizes items → Backend validates availability and prices → Order is created → Kitchen receives order → Kitchen prepares order → Order becomes ready → Waiter serves order → Owner records payment when required → Order is completed.

### Workflow B: Waiter-Assisted Ordering

Waiter logs in → Views tables → Selects a table → Adds customer items → Submits order → Kitchen receives order → Kitchen updates preparation status → Waiter serves order → Owner handles billing and payment.

### Workflow C: POS Counter Ordering

Owner opens POS → Creates counter order → Adds menu items → Backend calculates bill → Customer pays → Owner records payment → Kitchen receives order → Kitchen prepares order → Order is completed.

All three workflows must use centralized order creation and shared business logic.

## 6. Core Business Rules

### 6.1 Cafe Data Ownership

The application should support multiple cafes architecturally, even if the first deployment is for one pilot cafe.

Every cafe-owned business record must be associated with a `cafeId`.

Examples:

- Staff profiles.
- Tables.
- Menu categories.
- Menu items.
- Orders.
- Order items.
- Payments.
- Cafe settings.
- Audit logs.

The backend must validate cafe access for every protected operation.

Never trust client-supplied cafe IDs without authorization checks.

### 6.2 Order Types

- DINE_IN
- TAKEAWAY

### 6.3 Order Sources

- QR
- WAITER
- POS

### 6.4 Order Statuses

- PENDING
- ACCEPTED
- PREPARING
- READY
- SERVED
- COMPLETED
- CANCELLED

Only valid status transitions should be allowed.

### 6.5 Payment Statuses

- PENDING
- PARTIALLY_PAID
- PAID
- FAILED
- REFUNDED

Payment status and order status must remain separate.

### 6.6 Pricing Rules

- Store monetary values as integer paise.
- ₹100 must be stored as 10000 paise.
- Calculate totals on the backend.
- Validate prices and availability before accepting orders.
- Store purchased item snapshots at order creation.
- Historical orders must not change when menu items are updated.

### 6.7 Payment Integrity

- Cash and UPI payments can initially be recorded by the owner.
- Support partial and split payments.
- Online payments must be verified on the server.
- Verify payment signatures and webhooks.
- Use idempotency for payment operations.
- Preserve successful payment history.
- Refunds must be recorded as separate financial events.

### 6.8 Customer Access

- Basic menu browsing must not require login.
- QR ordering should work without mandatory registration.
- Customers must not access owner or staff dashboards.
- Validate public order operations on the backend.
- Avoid exposing private cafe or customer information.

## 7. Technology and Architecture Decisions

### Frontend

- Next.js App Router.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide React.

### Backend

- Convex.
- Convex Queries.
- Convex Mutations.
- Convex Actions.
- Convex HTTP Actions.
- Convex Real-Time Subscriptions.

### Authentication and Validation

- Better Auth with official Convex integration.
- Zod.
- React Hook Form where appropriate.

Better Auth is used for staff authentication. Customers can use public ordering without creating an account.

### Runtime and Testing

- Bun.
- Bun Test.
- React Testing Library.
- Playwright.
- Convex Test.
- axe-core / axe-playwright.

### Deployment and Infrastructure

- Vercel for Next.js.
- Convex Cloud for backend and database.
- Convex file storage initially.
- Cloudflare R2 only when a specific storage requirement justifies it.

### Integrations

- Razorpay for online payments when implemented.
- Postman for HTTP endpoints and webhook testing.
- GitHub Actions for CI.

These are approved architectural choices. Major changes require explicit evaluation and approval.

## 8. User Experience Direction

The Coffee House should have a premium, modern, warm, and clean visual identity.

Design principles:

- Coffee-inspired visual identity.
- Neutral backgrounds.
- Coffee-brown accent colors.
- Clear typography.
- Consistent spacing.
- Simple navigation.
- Minimal visual clutter.
- Fast interactions.
- Responsive layouts.

Different interfaces should serve different operational needs:

- Customer: mobile-first.
- Owner: desktop and tablet.
- Waiter: mobile and tablet.
- Kitchen: large, readable, touch-friendly interface.

Avoid unnecessary complexity and decorative elements that interfere with daily operations.

Operational clarity is more important than decorative animations.

## 9. Future Product Capabilities

Potential future capabilities include:

- Inventory management.
- Ingredient tracking.
- Supplier management.
- Reservations.
- Customer profiles.
- Loyalty programs.
- Coupons.
- Expense tracking.
- Multiple cafe locations.
- SaaS subscriptions.
- WhatsApp notifications.
- Receipt printer integration.
- Additional staff roles and granular permissions.

These are future product possibilities, not automatic requirements for the initial version.

Manager and Cashier roles can be introduced later only if real cafe requirements justify them.

## 10. Product Decision Principles

When evaluating new functionality, consider:

1. Does it solve a real cafe business problem?
2. Does it improve operational efficiency?
3. Does it improve the customer experience?
4. Is it practical for a small or medium-sized cafe?
5. Is it secure?
6. Is it maintainable?
7. Does it fit the existing architecture?
8. Is it necessary now, or should it remain a future capability?

Do not introduce features simply because they are technically interesting.

Avoid unnecessary roles, complicated workflows, and enterprise-level features that do not benefit the initial target customers.

## 11. Product Quality Standard

The Coffee House should be developed as a real business product.

The application must prioritize:

- Correct business workflows.
- Reliable order processing.
- Accurate billing.
- Secure payments.
- Cafe data isolation.
- Role-based permissions.
- Real-time operational updates.
- Simple staff workflows.
- Maintainable architecture.
- Consistent user experience.
- Automated testing.

Every feature should be designed with real cafe operations in mind.
