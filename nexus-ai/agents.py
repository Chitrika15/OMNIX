"""Rule-based supply chain & factory agents exchanging structured dicts. All data is synthetic."""

PRODUCTS = {
    "Electric Motor Assembly": {
        "sku": "EMA-500",
        "bom": {
            "Steel Sheets": 2,
            "Copper Wire": 1,
            "Aluminium Rods": 1,
            "Industrial Motors": 1,
            "Electronic Controllers": 1,
        },
        "unit_hours": 1.0,
        "description": "High-efficiency 3-phase industrial drive motor assembly",
    },
    "Industrial Servo Drive": {
        "sku": "ISD-220",
        "bom": {
            "Steel Sheets": 1,
            "Copper Wire": 2,
            "Aluminium Rods": 1,
            "Electronic Controllers": 2,
        },
        "unit_hours": 1.15,
        "description": "Closed-loop precision motion controller with dual inverter stage",
    },
    "Smart Inverter Unit": {
        "sku": "SIU-340",
        "bom": {
            "Copper Wire": 2,
            "Aluminium Rods": 2,
            "Electronic Controllers": 2,
        },
        "unit_hours": 0.85,
        "description": "Grid-adaptive regenerative power inverter module",
    },
    "Precision Gearbox": {
        "sku": "PGB-810",
        "bom": {
            "Steel Sheets": 3,
            "Aluminium Rods": 2,
            "Industrial Motors": 1,
        },
        "unit_hours": 1.25,
        "description": "Heavy-duty helical planetary reduction assembly",
    },
}

BOM = PRODUCTS["Electric Motor Assembly"]["bom"]

VENDORS = [
    {"name": "Alpha Industrial Supplies", "price": 1.00, "days": 7, "reliability": 92, "active": True, "region": "Chennai", "esg": 86},
    {"name": "PrimeTech Components", "price": 1.08, "days": 4, "reliability": 96, "active": True, "region": "Bengaluru", "esg": 91},
    {"name": "Global Manufacturing Traders", "price": 0.93, "days": 12, "reliability": 78, "active": True, "region": "Mumbai", "esg": 74},
]

COST = {
    "Steel Sheets": 900,
    "Copper Wire": 600,
    "Aluminium Rods": 400,
    "Industrial Motors": 8500,
    "Electronic Controllers": 3200,
}

DEFAULT_TRANSPORT = [
    {"vehicle": "TN 38 AB 1024", "route": ["Chennai", "Salem", "Plant"], "status": "In transit", "progress": 60, "eta": "6 h", "cost": 18000, "cargo": "Steel & Copper Batch", "driver": "R. Karthik"},
    {"vehicle": "TN 38 CD 2045", "route": ["Plant", "Erode", "Bengaluru"], "status": "Delayed", "progress": 35, "eta": "19 h", "cost": 22500, "cargo": "Motor Assemblies", "driver": "S. Murugan"},
    {"vehicle": "TN 37 EF 3012", "route": ["Plant", "Coimbatore"], "status": "Delivered", "progress": 100, "eta": "Done", "cost": 4200, "cargo": "Electronic Controllers", "driver": "V. Arun"},
]

DEFAULT_INVOICES = [
    {"id": "INV-101", "vendor": "Alpha Industrial Supplies", "amount": 240000, "status": "Paid", "date": "2026-11-12", "category": "Raw Materials"},
    {"id": "INV-102", "vendor": "PrimeTech Components", "amount": 310000, "status": "Pending", "date": "2026-11-24", "category": "Controllers"},
    {"id": "INV-103", "vendor": "Global Manufacturing Traders", "amount": 275000, "status": "Pending", "date": "2026-11-29", "category": "Metals"},
    {"id": "INV-104", "vendor": "Alpha Industrial Supplies", "amount": 1450000, "status": "Pending", "date": "2026-12-03", "category": "Emergency Procurement"},
    {"id": "INV-105", "vendor": "PrimeTech Components", "amount": 260000, "status": "Paid", "date": "2026-12-06", "category": "Motors"},
]

DEFAULT_PRODUCTION = [
    {"task": "Cutting", "start": 0, "days": 4, "progress": 100, "delayed": False, "line": "CNC Bay A"},
    {"task": "Winding", "start": 3, "days": 6, "progress": 55, "delayed": True, "line": "Coil Line 2"},
    {"task": "Assembly", "start": 8, "days": 7, "progress": 10, "delayed": False, "line": "Main Floor"},
    {"task": "Testing", "start": 14, "days": 3, "progress": 0, "delayed": False, "line": "QA Rig 1"},
]


def seed():
    return {
        "stock": {
            "Steel Sheets": 120,
            "Copper Wire": 45,
            "Aluminium Rods": 200,
            "Industrial Motors": 12,
            "Electronic Controllers": 8,
        },
        "reorder": {
            "Steel Sheets": 150,
            "Copper Wire": 100,
            "Aluminium Rods": 120,
            "Industrial Motors": 20,
            "Electronic Controllers": 25,
        },
        "budget": 10000000,
        "spent": 2400000,
        "capacity": 30,
        "extra_shift": False,
        "orders": [],
        "log": [],
        "vendors": [dict(v) for v in VENDORS],
        "transport": [dict(t) for t in DEFAULT_TRANSPORT],
        "invoices": [dict(i) for i in DEFAULT_INVOICES],
        "production": [dict(p) for p in DEFAULT_PRODUCTION],
    }


def migrate_state(s):
    """Ensure older db snapshots gain new state keys without breaking."""
    defaults = seed()
    for k, v in defaults.items():
        if k not in s:
            s[k] = v
    for v in s["vendors"]:
        v.setdefault("active", True)
        v.setdefault("region", "India")
        v.setdefault("esg", 80)
    return s


def report(agent, found, why, data, action, if_not, risk, **x):
    return dict(
        agent=agent,
        found=found,
        why=why,
        data=data,
        action=action,
        if_ignored=if_not,
        risk=min(100, max(0, round(risk))),
        **x,
    )


def get_bom(product_name):
    spec = PRODUCTS.get(product_name or "Electric Motor Assembly", PRODUCTS["Electric Motor Assembly"])
    return spec["bom"], spec["unit_hours"]


def analyze(s, o, delay=0, price_up=0, capacity_override=None):
    q = o["quantity"]
    due = o["days"]
    product = o.get("product", "Electric Motor Assembly")
    bom, unit_hours = get_bom(product)

    short = {m: n * q - s["stock"].get(m, 0) for m, n in bom.items() if n * q > s["stock"].get(m, 0)}
    inv = report(
        "Inventory",
        f"{len(short)} materials are short" if short else "All materials available in stock",
        f"{q} units of {product} checked against current stock",
        "Stock and product bill of materials",
        "Buy the shortfall" if short else "Reserve existing stock",
        "Production cannot finish",
        len(short) * 18,
        shortages=short,
        product=product,
    )

    vendor_pool = s.get("vendors") or VENDORS
    active_vendors = [v for v in vendor_pool if v.get("active", True)]
    disrupted = len(active_vendors) == 0
    candidates = active_vendors if active_vendors else vendor_pool

    def lead(v):
        return v["days"] + delay

    def score(v):
        return v["reliability"] - lead(v) * 2 - v["price"] * 30

    v = max(candidates, key=score)
    cost = round(sum(COST.get(m, 500) * n for m, n in short.items()) * v["price"] * (1 + price_up / 100))
    pro_risk = (100 - v["reliability"] + delay * 5) + (25 if disrupted else 0)
    pro = report(
        "Procurement",
        f"Best supplier: {v['name']}" + (" (fallback - all disrupted)" if disrupted else ""),
        "Best balance of reliability, speed and price" if not disrupted else "All primary vendors marked disrupted; using fallback quote",
        f"{len(candidates)} active vendor quotes",
        f"Draft purchase order for Rs {cost:,}" if cost else "No external purchase required",
        "Shortages remain",
        pro_risk,
        vendor=v["name"],
        cost=cost,
        quotes=[
            dict(
                x,
                score=round(score(x), 1),
                total=round(sum(COST.get(m, 500) * n for m, n in short.items()) * x["price"] * (1 + price_up / 100)),
            )
            for x in candidates
        ],
    )

    freight = 18000 if short else 0
    left = s["budget"] - s["spent"]
    total = cost + freight
    fin = report(
        "Finance",
        "Within budget" if total <= left else "Over budget",
        f"Needs Rs {total:,}; Rs {left:,} available",
        "Budget and spend",
        "Release budget after approval" if total <= left else "Seek more budget or reduce quantity",
        "Overspending or stalled purchase",
        (total / left * 100) if left > 0 else 100,
        cost=total,
    )

    units = sum(short.values())
    truck = "TN 38 AB 1024" if units > 500 else "TN 37 EF 3012"
    eta = lead(v) + 2 if short else 0
    tra = report(
        "Transport",
        f"Material arrives in about {eta} days" if short else "No inbound shipment required",
        f"{units} shortfall units to move (simulated route)" if short else "Materials already staged at plant",
        "Fleet and supplier lead time",
        f"Allocate {truck}" if short else "Internal warehouse transfer only",
        "Material waits at supplier",
        (20 + delay * 8) if short else 8,
        eta=eta,
        vehicle=truck,
        cost=freight,
    )

    eff_cap = max(5, round((capacity_override or s["capacity"]) / unit_hours))
    make = -(-q // eff_cap)
    finish = eta + make
    late = max(0, finish - due)
    ops = report(
        "Operations",
        f"Delivery late by {late} days" if late else "Order can be delivered on time",
        f"{eta}d material + {make}d production ({eff_cap}/day effective) vs {due}d deadline",
        f"Capacity {eff_cap}/day ({product})",
        "Add extra shift or split delivery" if late else "Schedule production",
        "Customer deadline at risk",
        30 + late * 7 if late else finish / max(1, due) * 40,
        finish=finish,
        late=late,
        production_days=make,
        effective_capacity=eff_cap,
    )

    reps = [inv, pro, fin, tra, ops]
    risk = round(sum(r["risk"] for r in reps) / 5)
    plan = report(
        "Orchestrator",
        f"Plan ready: {finish} days, Rs {total:,}",
        "Combined five agent reports",
        "Outputs of all agents",
        "; ".join(r["action"] for r in reps),
        "Order is not fulfilled",
        risk,
        cost=total,
        finish=finish,
        late=late,
        feasible=total <= left and not late and not disrupted,
        product=product,
    )
    return reps + [plan]
