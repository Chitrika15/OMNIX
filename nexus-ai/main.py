import asyncio
import datetime
import json
import os
import sqlite3
import threading
import urllib.request
from pathlib import Path
from typing import Optional

from fastapi import Body, FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fpdf import FPDF
from pydantic import BaseModel, Field

from agents import (
    BOM,
    COST,
    PRODUCTS,
    VENDORS,
    analyze,
    get_bom,
    migrate_state,
    seed,
)

app = FastAPI(title="OMNIX (simulated)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

db = sqlite3.connect("omnix.db", check_same_thread=False)
lock = threading.Lock()
db.execute("create table if not exists state(id integer primary key, data text)")


def save(s):
    db.execute("replace into state values(1, ?)", (json.dumps(s),))
    db.commit()


def load():
    r = db.execute("select data from state").fetchone()
    if r:
        return migrate_state(json.loads(r[0]))
    s = seed()
    save(s)
    return s


def log(s, msg):
    s["log"].append(f"{datetime.datetime.now():%H:%M:%S}  {msg}")
    if len(s["log"]) > 200:
        s["log"] = s["log"][-200:]


class Order(BaseModel):
    customer: str = Field(min_length=1, max_length=60)
    quantity: int = Field(gt=0, le=100000)
    days: int = Field(gt=0, le=365)
    product: str = Field("Electric Motor Assembly", min_length=1, max_length=80)
    priority: str = Field("Normal", max_length=20)
    notes: str = Field("", max_length=300)


class WhatIf(Order):
    delay: int = Field(0, ge=0, le=60)
    price_up: float = Field(0, ge=0, le=200)
    capacity_override: Optional[int] = Field(None, ge=5, le=200)


class Cmd(BaseModel):
    text: str = Field(max_length=300)


class DecisionNote(BaseModel):
    note: str = Field("", max_length=200)


class RestockRequest(BaseModel):
    material: str = Field(min_length=1, max_length=80)
    amount: int = Field(100, gt=0, le=100000)


class ReorderUpdate(BaseModel):
    reorder: int = Field(ge=0, le=100000)


def find(s, i):
    for o in s["orders"]:
        if o["id"] == i:
            return o
    raise HTTPException(404, "Order not found")


def _build_approvals(o):
    inv, pro, fin, tra, ops, plan = o["reports"]
    return [
        dict(
            kind=k,
            agent=r["agent"],
            action=r["action"],
            reason=r["why"],
            found=r["found"],
            cost=c,
            risk=r["risk"],
            state="Pending",
            note="",
        )
        for k, r, c in [
            ("Purchase order", pro, pro["cost"]),
            ("Supplier selection", pro, pro["cost"]),
            ("Budget", fin, fin["cost"]),
            ("Transport allocation", tra, tra["cost"]),
            ("Production schedule", ops, 0),
        ]
    ]


def _try_execute_order(s, o):
    fresh = analyze(s, o)
    cost = fresh[-1]["cost"]
    if cost > o["reports"][-1]["cost"] or cost > s["budget"] - s["spent"]:
        o["status"] = "Changes requested"
        log(s, f"Order {o['id']} not executed: cost or budget changed, analyze again")
        return False

    bom, _ = get_bom(o.get("product", "Electric Motor Assembly"))
    for mat, q in bom.items():
        s["stock"][mat] = max(0, s["stock"].get(mat, 0) - q * o["quantity"])
    s["spent"] += cost
    o["status"] = "Executed (simulated)"
    p = o["reports"][1]
    o["po"] = f"PO-{o['id']:03d} (simulated): {p['vendor']}, Rs {p['cost']:,}"
    log(s, o["po"])

    if cost > 0:
        s["invoices"].append(
            {
                "id": f"INV-{100 + len(s['invoices']) + 1}",
                "vendor": p["vendor"],
                "amount": cost,
                "status": "Pending",
                "date": datetime.date.today().isoformat(),
                "category": f"Order #{o['id']} ({o.get('product', 'Motor')})",
            }
        )
    return True


@app.get("/legacy")
def legacy_home():
    return FileResponse("static/index.html")


@app.get("/api/products")
def get_products():
    return PRODUCTS


@app.get("/api/dashboard")
def dashboard():
    s = load()
    low = [m for m, v in s["stock"].items() if v < s["reorder"].get(m, 0)]
    done = [o for o in s["orders"] if o.get("reports")]
    avg_risk = round(done[-1]["reports"][-1]["risk"]) if done else 0
    delayed_fleet = sum(1 for t in s["transport"] if t["status"] == "Delayed")
    pending_approvals = sum(
        a["state"] == "Pending"
        for o in s["orders"]
        if o["status"] == "Awaiting approval"
        for a in o.get("approvals", [])
    )
    return dict(
        s,
        low=low,
        products=PRODUCTS,
        kpis={
            "Orders": len(s["orders"]),
            "Inventory health": f"{max(0, 100 - 20 * len(low))}%",
            "Waiting for approval": pending_approvals,
            "Budget used": f"{s['spent'] / s['budget']:.0%}" if s["budget"] else "0%",
        },
        summary={
            "avg_risk": avg_risk,
            "delayed_fleet": delayed_fleet,
            "active_vendors": sum(1 for v in s["vendors"] if v.get("active", True)),
            "total_vendors": len(s["vendors"]),
            "delayed_tasks": sum(1 for p in s["production"] if p.get("delayed")),
            "remaining_budget": max(0, s["budget"] - s["spent"]),
        },
    )


@app.post("/api/orders")
def create(o: Order):
    with lock:
        s = load()
        next_id = max((x["id"] for x in s["orders"]), default=0) + 1
        n = dict(
            o.model_dump(),
            id=next_id,
            status="New",
            created_at=datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
            reports=[],
            approvals=[],
        )
        s["orders"].append(n)
        log(s, f"Order {n['id']} received from {o.customer} ({o.quantity}x {o.product})")
        save(s)
        return n


@app.delete("/api/orders/{i}")
def delete_order(i: int):
    with lock:
        s = load()
        o = find(s, i)
        if o["status"] == "Executed (simulated)":
            raise HTTPException(409, "Cannot cancel an already executed order")
        s["orders"] = [x for x in s["orders"] if x["id"] != i]
        log(s, f"Order {i} ({o['customer']}) cancelled and removed")
        save(s)
        return {"ok": True}


@app.post("/api/orders/{i}/analyze")
def run(i: int):
    with lock:
        s = load()
        o = find(s, i)
        if o["status"] not in ("New", "Changes requested"):
            raise HTTPException(409, "Order was already analyzed")
        o["reports"] = analyze(s, o)
        o["status"] = "Awaiting approval"
        o["approvals"] = _build_approvals(o)
        for r in o["reports"]:
            log(s, f"{r['agent']}: {r['found']}")
        save(s)
        return o


@app.get("/api/approvals")
def approvals():
    return [
        dict(
            a,
            id=f"{o['id']}-{n}",
            order=o["id"],
            customer=o["customer"],
            product=o.get("product", "Electric Motor Assembly"),
            quantity=o["quantity"],
            order_status=o["status"],
            open=o["status"] == "Awaiting approval" and a["state"] == "Pending",
        )
        for o in load()["orders"]
        for n, a in enumerate(o.get("approvals", []))
    ]


@app.post("/api/approvals/order/{i}/approve-all")
def approve_all_for_order(i: int, body: Optional[DecisionNote] = Body(default=None)):
    with lock:
        s = load()
        o = find(s, i)
        if o["status"] != "Awaiting approval":
            raise HTTPException(409, "Order is not awaiting approval")
        note = body.note if body else ""
        changed = 0
        for a in o.get("approvals", []):
            if a["state"] == "Pending":
                a["state"] = "Approved"
                if note:
                    a["note"] = note
                changed += 1
        if changed == 0:
            raise HTTPException(409, "No pending approvals left for this order")
        log(s, f"Manager: bulk-approved {changed} items for order {i}")
        if all(x["state"] == "Approved" for x in o["approvals"]):
            _try_execute_order(s, o)
        save(s)
        return o


@app.post("/api/approvals/{key}/{decision}")
def decide(key: str, decision: str, body: Optional[DecisionNote] = Body(default=None)):
    states = {"approve": "Approved", "reject": "Rejected", "request-changes": "Changes requested"}
    if decision not in states:
        raise HTTPException(404, "Unknown decision")
    try:
        i, n = map(int, key.split("-"))
    except ValueError:
        raise HTTPException(422, "Bad approval id")
    with lock:
        s = load()
        o = find(s, i)
        if o["status"] != "Awaiting approval" or not 0 <= n < len(o["approvals"]) or o["approvals"][n]["state"] != "Pending":
            raise HTTPException(409, "This item is not waiting for approval")
        a = o["approvals"][n]
        a["state"] = states[decision]
        if body and body.note:
            a["note"] = body.note
        log(s, f"Manager: order {i} {a['kind']} {a['state']}")
        if decision != "approve":
            o["status"] = a["state"]
        elif all(x["state"] == "Approved" for x in o["approvals"]):
            _try_execute_order(s, o)
        save(s)
        return o


@app.get("/api/activities")
def activities():
    return load()["log"]


@app.get("/api/agents")
def agents_latest():
    done = [o for o in load()["orders"] if o.get("reports")]
    return done[-1]["reports"] if done else []


@app.get("/api/risks")
def risks():
    names = ["Inventory shortage", "Supplier delay", "Financial overspending", "Transport", "Production delay"]
    reps = agents_latest()
    return [
        {
            "name": n,
            "score": r["risk"],
            "level": "High" if r["risk"] > 66 else "Medium" if r["risk"] > 33 else "Low",
            "why": r["why"],
            "action": r["action"],
        }
        for n, r in zip(names, reps)
    ]


@app.get("/api/report.pdf")
def report_pdf():
    d = dashboard()
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 15)
    pdf.cell(0, 10, "OMNIX - Executive Operations Report", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=9)
    pdf.cell(0, 6, f"Generated: {datetime.datetime.now():%Y-%m-%d %H:%M:%S} | Synthetic Simulation Data", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "1. Key Performance Indicators", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    for k, v in d["kpis"].items():
        pdf.cell(0, 6, f"- {k}: {v}", new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, f"- Low stock alerts: {', '.join(d['low']) or 'None'}", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "2. Inventory Snapshot", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    for m, qty in d["stock"].items():
        th = d["reorder"].get(m, 0)
        flag = " [LOW]" if qty < th else ""
        pdf.cell(0, 6, f"- {m}: {qty} units (reorder at {th}){flag}", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "3. Latest Multi-Agent Assessment", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    reps = agents_latest()
    if reps:
        for r in reps:
            text = f"[{r['agent']} | Risk {r['risk']}/100] {r['found']}. Action: {r['action']}"
            pdf.multi_cell(0, 6, text.replace("₹", "Rs ").encode("latin-1", "replace").decode("latin-1"), new_x="LMARGIN", new_y="NEXT")
    else:
        pdf.cell(0, 6, "No order analysis run yet.", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "4. Recent Activity Log", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=9)
    for line in d["log"][-12:]:
        pdf.multi_cell(0, 5, line.replace("₹", "Rs ").encode("latin-1", "replace").decode("latin-1"), new_x="LMARGIN", new_y="NEXT")

    return Response(
        bytes(pdf.output()),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=omnix-report.pdf"},
    )


def gemini(question, facts):
    key, model = os.getenv("GEMINI_API_KEY"), os.getenv("GEMINI_MODEL")
    if not (key and model):
        return None
    body = {
        "contents": [
            {
                "parts": [
                    {
                        "text": f"Answer concisely as an operations copilot using only these synthetic facts: {facts}\nQuestion: {question}"
                    }
                ]
            }
        ]
    }
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        json.dumps(body).encode(),
        {"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.load(r)["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        return None


@app.post("/api/simulation/what-if")
def whatif(w: WhatIf):
    return analyze(load(), w.model_dump(), w.delay, w.price_up, w.capacity_override)


@app.post("/api/ai/command")
def command(c: Cmd):
    s = load()
    t = c.text.lower()
    low = [m for m, v in s["stock"].items() if v < s["reorder"].get(m, 0)]

    if any(k in t for k in ("stock", "inventory", "shortage", "restock", "material")):
        if low:
            details = ", ".join(f"{m} ({s['stock'][m]}/{s['reorder'][m]})" for m in low)
            return {"answer": f"Inventory Agent: {len(low)} materials below reorder threshold — {details}. Recommend running Auto-Replenish on the Inventory page."}
        return {"answer": "Inventory Agent: All 5 tracked materials are above their reorder thresholds."}

    if any(k in t for k in ("supplier", "vendor", "cheap", "fast", "reliable", "procurement")):
        active = [v for v in s["vendors"] if v.get("active", True)]
        if not active:
            return {"answer": "Procurement Agent: Warning — all vendors are currently marked disrupted! Restore at least one vendor in Procurement."}
        cheapest = min(active, key=lambda v: v["price"])
        fastest = min(active, key=lambda v: v["days"])
        reliable = max(active, key=lambda v: v["reliability"])
        return {
            "answer": (
                f"Procurement Agent ({len(active)} active vendors): "
                f"Cheapest is {cheapest['name']} ({cheapest['price']}x price, {cheapest['days']}d); "
                f"Fastest is {fastest['name']} ({fastest['days']}d, {fastest['reliability']}% reliable); "
                f"Most reliable is {reliable['name']} ({reliable['reliability']}%)."
            )
        }

    if any(k in t for k in ("budget", "expense", "spend", "finance", "invoice", "unusual", "anomaly")):
        left = max(0, s["budget"] - s["spent"])
        unpaid = [x for x in s["invoices"] if x["status"] != "Paid"]
        return {
            "answer": (
                f"Finance Agent: Rs {s['spent']:,} spent of Rs {s['budget']:,} ({s['spent']/s['budget']:.0%} utilized, Rs {left:,} available). "
                f"There are {len(unpaid)} pending invoices totaling Rs {sum(x['amount'] for x in unpaid):,}."
            )
        }

    if any(k in t for k in ("transport", "fleet", "truck", "delivery", "shipping", "route")):
        delayed = [x for x in s["transport"] if x["status"] == "Delayed"]
        if delayed:
            d0 = delayed[0]
            return {"answer": f"Transport Agent: {len(delayed)} delayed shipment(s) — {d0['vehicle']} ({' -> '.join(d0['route'])}, ETA {d0['eta']}). You can reroute it from the Transport tab."}
        return {"answer": f"Transport Agent: All {len(s['transport'])} fleet vehicles are operating on schedule."}

    if any(k in t for k in ("production", "capacity", "shift", "plant", "operation", "delay")):
        delayed_tasks = [p["task"] for p in s["production"] if p.get("delayed")]
        return {
            "answer": (
                f"Operations Agent: Current plant capacity is {s['capacity']} units/day "
                f"({'Extra Shift ACTIVE' if s.get('extra_shift') else 'Standard Shift'}). "
                f"Delayed stage(s): {', '.join(delayed_tasks) or 'None'}."
            )
        }

    if any(k in t for k in ("order", "approval", "pending", "status")):
        pending = sum(
            a["state"] == "Pending"
            for o in s["orders"]
            if o["status"] == "Awaiting approval"
            for a in o.get("approvals", [])
        )
        return {
            "answer": f"Orchestrator: {len(s['orders'])} total order(s), {pending} individual approval item(s) waiting for manager decision."
        }

    if any(k in t for k in ("risk", "summary", "brief", "overview", "help")):
        d = dashboard()
        return {
            "answer": (
                f"Executive Brief: {len(s['orders'])} orders, Inventory Health {d['kpis']['Inventory health']}, "
                f"Budget Used {d['kpis']['Budget used']}, Avg Risk {d['summary']['avg_risk']}/100, "
                f"{d['summary']['delayed_fleet']} delayed truck(s), {d['summary']['delayed_tasks']} delayed production stage(s)."
            )
        }

    d = dashboard()
    ai = gemini(
        c.text,
        {"kpis": d["kpis"], "stock": s["stock"], "reorder": s["reorder"], "vendors": s["vendors"], "summary": d["summary"]},
    )
    return {
        "answer": (
            f"Gemini: {ai}"
            if ai
            else "Try asking about stock shortages, cheapest/fastest supplier, budget & invoices, fleet delays, production capacity, pending approvals, or an executive risk brief."
        )
    }


@app.post("/api/inventory/restock")
def restock_inventory(req: RestockRequest):
    with lock:
        s = load()
        if req.material == "ALL":
            replenished = []
            total_cost = 0
            for m, qty in list(s["stock"].items()):
                target = s["reorder"].get(m, 100) + 60
                if qty < target:
                    diff = target - qty
                    s["stock"][m] = target
                    total_cost += diff * COST.get(m, 500)
                    replenished.append(f"{m} (+{diff})")
            if replenished:
                s["spent"] += total_cost
                log(s, f"Inventory: auto-replenished {', '.join(replenished)} (Rs {total_cost:,})")
            else:
                log(s, "Inventory: auto-replenish checked; all materials already stocked")
            save(s)
            return {"ok": True, "replenished": replenished, "cost": total_cost, "stock": s["stock"]}

        if req.material not in s["stock"]:
            raise HTTPException(404, "Material not found")
        s["stock"][req.material] += req.amount
        cost = req.amount * COST.get(req.material, 500)
        s["spent"] += cost
        log(s, f"Inventory: restocked +{req.amount} {req.material} (Rs {cost:,})")
        save(s)
        return {"ok": True, "material": req.material, "stock": s["stock"][req.material], "cost": cost}


@app.patch("/api/inventory/{material}")
def update_reorder(material: str, body: ReorderUpdate):
    with lock:
        s = load()
        if material not in s["stock"]:
            raise HTTPException(404, "Material not found")
        s["reorder"][material] = body.reorder
        log(s, f"Inventory: updated {material} reorder level to {body.reorder}")
        save(s)
        return {"material": material, "reorder": body.reorder}


@app.post("/api/demo")
def run_demo():
    with lock:
        s = seed()
        o1 = {
            "id": 1,
            "customer": "Apex Mobility Corp",
            "product": "Smart Inverter Unit",
            "quantity": 120,
            "days": 18,
            "priority": "Normal",
            "notes": "Baseline fulfillment completed",
            "status": "New",
            "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
            "reports": [],
            "approvals": [],
        }
        o1["reports"] = analyze(s, o1)
        o1["approvals"] = _build_approvals(o1)
        for a in o1["approvals"]:
            a["state"] = "Approved"
        _try_execute_order(s, o1)
        s["orders"].append(o1)

        o2 = {
            "id": 2,
            "customer": "ABC Automotive",
            "product": "Electric Motor Assembly",
            "quantity": 500,
            "days": 30,
            "priority": "High",
            "notes": "Flagship Q4 EV drivetrain batch",
            "status": "Awaiting approval",
            "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
            "reports": [],
            "approvals": [],
        }
        o2["reports"] = analyze(s, o2)
        o2["approvals"] = _build_approvals(o2)
        s["orders"].append(o2)

        log(s, "Demo scenario initialized: Order #1 executed, Order #2 awaiting manager approvals")
        save(s)
        return {"ok": True, "orders": s["orders"]}


@app.post("/api/reset")
def reset():
    with lock:
        s = seed()
        log(s, "Simulation reset to baseline state")
        save(s)
        return {"ok": True}


@app.websocket("/ws")
async def ws(w: WebSocket):
    await w.accept()
    try:
        while True:
            await w.send_json(load()["log"][-20:])
            await asyncio.sleep(1.2)
    except (WebSocketDisconnect, RuntimeError):
        pass


import extras

app.include_router(extras.r)


@app.get("/api/inventory")
def inventory():
    s = load()
    return [
        {
            "material": m,
            "stock": v,
            "reorder": s["reorder"].get(m, 0),
            "unit_cost": COST.get(m, 500),
            "bom_motor": BOM.get(m, 0),
        }
        for m, v in s["stock"].items()
    ]


@app.get("/api/orders")
def orders():
    return load()["orders"]


DIST_DIR = Path(__file__).parent / "frontend" / "dist"
if (DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(DIST_DIR / "assets")), name="assets")


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/") or full_path == "ws":
        raise HTTPException(404, "Not found")
    dist_index = DIST_DIR / "index.html"
    if dist_index.exists():
        return FileResponse(str(dist_index))
    return FileResponse("static/index.html")
