# API Reference
Request bodies and interactive Swagger docs: see `/docs` on the running server.

## Core & Simulation
- `GET /` — Main UI (`frontend/dist` if built, else `static/index.html`)
- `GET /legacy` — Classic single-page fallback UI
- `GET /api/dashboard` — Full state snapshot, KPIs, products catalog, and operational summary
- `GET /api/products` — Product SKU catalog and Bills of Materials (BOM)
- `POST /api/demo` — Initialize flagship demo scenario with executed and pending orders
- `POST /api/reset` — Reset simulation database to baseline

## Orders, Approvals & Multi-Agent Analysis
- `GET /api/orders` — List all orders
- `POST /api/orders` — Create a new order (supports product SKU, priority, notes)
- `DELETE /api/orders/{i}` — Cancel and remove an unexecuted order
- `POST /api/orders/{i}/analyze` — Run 6-agent analysis and generate 5 approval items
- `GET /api/approvals` — List approval items across orders
- `POST /api/approvals/{key}/{decision}` — Approve, reject, or request changes (optional `{note}`)
- `POST /api/approvals/order/{i}/approve-all` — Batch-approve remaining checkpoints for order `i`
- `POST /api/simulation/what-if` — Run non-persistent stress test with delay, price inflation, and capacity override
- `GET /api/agents` — Latest saved 6-agent reports
- `POST /api/ai/command` — Natural-language operations copilot (rule-based + optional Gemini)

## Departments & Telemetry
- `GET /api/inventory` — Material stock, unit costs, and reorder levels
- `POST /api/inventory/restock` — Restock specific material or `"ALL"` low-stock items
- `PATCH /api/inventory/{material}` — Update reorder threshold
- `GET /api/forecast` — Linear-regression stockout horizon forecast
- `GET /api/vendors` — Supplier quotes and composite agent scores
- `POST /api/vendors` — Onboard a custom vendor
- `POST /api/vendors/{name}/toggle` — Simulate vendor outage or recovery
- `GET /api/transport` — Fleet routes and shipment telemetry
- `POST /api/transport/{vehicle}/action/{kind}` — Resolve delay, advance progress, or reset route
- `GET /api/finance` — Budget utilization, monthly spend, and anomaly-checked invoices
- `POST /api/finance/invoices/{inv_id}/pay` — Mark an invoice Paid
- `POST /api/finance/budget` — Update annual budget cap
- `GET /api/production` — Production Gantt tasks, capacity, and shift status
- `POST /api/production/{task}/expedite` — Resolve delay or advance production stage
- `POST /api/production/shift` — Toggle extra plant shift (30 vs 45 units/day)
- `GET /api/risks` — Risk breakdown from latest analysis
- `GET /api/activities` — Activity log entries
- `GET /api/report.pdf` — Download multi-section executive PDF report
- `WS /ws` — Real-time activity stream
