"""Synthetic department data, forecasting models, and interactive operational controls."""

from statistics import median
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

r = APIRouter(prefix="/api")

USAGE = {
    "Steel Sheets": [14, 15, 17, 16, 19, 20],
    "Copper Wire": [6, 7, 7, 9, 10, 11],
    "Aluminium Rods": [9, 8, 10, 9, 9, 10],
    "Industrial Motors": [1, 2, 2, 2, 3, 3],
    "Electronic Controllers": [1, 1, 2, 2, 2, 3],
}


class VendorCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    price: float = Field(gt=0.5, le=3.0)
    days: int = Field(ge=1, le=60)
    reliability: int = Field(ge=10, le=100)
    region: str = Field("Coimbatore", min_length=2, max_length=40)
    esg: int = Field(82, ge=1, le=100)


class BudgetUpdate(BaseModel):
    budget: int = Field(ge=100000, le=100000000)


def forecast(y):
    """Least-squares linear regression: predicted usage for the next day."""
    n = len(y)
    mx = (n - 1) / 2
    my = sum(y) / n
    denom = sum((i - mx) ** 2 for i in range(n)) or 1
    slope = sum((i - mx) * (v - my) for i, v in enumerate(y)) / denom
    return max(0.1, my + slope * (n - mx))


@r.get("/forecast")
def stockout():
    from main import load

    s = load()
    res = []
    for m, y in USAGE.items():
        daily = round(forecast(y), 1)
        stock = s["stock"].get(m, 0)
        days_left = round(stock / daily, 1)
        status = "Critical" if days_left < 5 else "Warning" if days_left < 12 else "Healthy"
        res.append(
            {
                "material": m,
                "stock": stock,
                "reorder": s["reorder"].get(m, 0),
                "daily": daily,
                "days_left": days_left,
                "status": status,
                "history": y,
            }
        )
    return res


@r.get("/transport")
def transport():
    from main import load

    return load()["transport"]


@r.post("/transport/{vehicle}/action/{kind}")
def transport_action(vehicle: str, kind: str):
    from main import load, save, log, lock

    with lock:
        s = load()
        target = next((t for t in s["transport"] if t["vehicle"] == vehicle), None)
        if not target:
            raise HTTPException(404, "Vehicle not found")
        if kind == "resolve":
            if target["status"] == "Delayed":
                target["status"] = "In transit"
                target["progress"] = min(95, target["progress"] + 25)
                target["eta"] = "4 h"
                log(s, f"Transport: rerouted {vehicle}; delay cleared (ETA 4 h)")
            else:
                target["progress"] = min(100, target["progress"] + 20)
                if target["progress"] >= 100:
                    target["status"] = "Delivered"
                    target["eta"] = "Done"
                log(s, f"Transport: expedited {vehicle} ({target['progress']}%)")
        elif kind == "advance":
            target["progress"] = min(100, target["progress"] + 25)
            if target["progress"] >= 100:
                target["status"] = "Delivered"
                target["eta"] = "Done"
            else:
                target["status"] = "In transit"
                rem_hours = max(1, round((100 - target["progress"]) / 8))
                target["eta"] = f"{rem_hours} h"
            log(s, f"Transport: {vehicle} updated to {target['progress']}% ({target['status']})")
        elif kind == "reset-route":
            target["status"] = "In transit"
            target["progress"] = 15
            target["eta"] = "12 h"
            log(s, f"Transport: {vehicle} dispatched on new simulated run")
        else:
            raise HTTPException(400, "Unknown transport action")
        save(s)
        return target


@r.get("/finance")
def finance():
    from main import load

    s = load()
    rows = s["invoices"]
    amounts = [x["amount"] for x in rows] or [0]
    mid = median(amounts)
    invoices = [
        dict(x, unusual=x["amount"] > 3 * mid)
        for x in rows
    ]
    return {
        "invoices": invoices,
        "rule": f"Unusual means over 3x the median invoice (Rs {round(mid):,})",
        "budget": s["budget"],
        "spent": s["spent"],
        "remaining": max(0, s["budget"] - s["spent"]),
        "monthly": [
            {"month": m, "spend": v}
            for m, v in zip(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], [320, 410, 380, 450, 520, round(s["spent"] / 10000)])
        ],
    }


@r.post("/finance/invoices/{inv_id}/pay")
def pay_invoice(inv_id: str):
    from main import load, save, log, lock

    with lock:
        s = load()
        inv = next((x for x in s["invoices"] if x["id"] == inv_id), None)
        if not inv:
            raise HTTPException(404, "Invoice not found")
        if inv["status"] == "Paid":
            return inv
        inv["status"] = "Paid"
        log(s, f"Finance: marked {inv_id} (Rs {inv['amount']:,}) as Paid")
        save(s)
        return inv


@r.post("/finance/budget")
def update_budget(b: BudgetUpdate):
    from main import load, save, log, lock

    with lock:
        s = load()
        s["budget"] = b.budget
        log(s, f"Finance: updated annual budget cap to Rs {b.budget:,}")
        save(s)
        return {"budget": s["budget"], "spent": s["spent"]}


@r.get("/production")
def production():
    from main import load

    s = load()
    return {
        "tasks": s["production"],
        "capacity": s["capacity"],
        "extra_shift": s.get("extra_shift", False),
    }


@r.post("/production/{task}/expedite")
def expedite_task(task: str):
    from main import load, save, log, lock

    with lock:
        s = load()
        item = next((t for t in s["production"] if t["task"] == task), None)
        if not item:
            raise HTTPException(404, "Task not found")
        item["delayed"] = False
        item["progress"] = min(100, item["progress"] + 25)
        log(s, f"Operations: expedited {task} on {item.get('line', 'floor')} to {item['progress']}%")
        save(s)
        return item


@r.post("/production/shift")
def toggle_shift():
    from main import load, save, log, lock

    with lock:
        s = load()
        extra = not s.get("extra_shift", False)
        s["extra_shift"] = extra
        s["capacity"] = 45 if extra else 30
        log(s, f"Operations: {'activated' if extra else 'deactivated'} extra shift (capacity {s['capacity']} units/day)")
        save(s)
        return {"capacity": s["capacity"], "extra_shift": extra}


@r.get("/vendors")
def vendors():
    from main import load

    s = load()
    res = []
    for v in s["vendors"]:
        score = round(v["reliability"] - v["days"] * 2 - v["price"] * 30, 1)
        res.append(dict(v, score=score))
    return res


@r.post("/vendors/{name}/toggle")
def toggle_vendor(name: str):
    from main import load, save, log, lock

    with lock:
        s = load()
        v = next((x for x in s["vendors"] if x["name"] == name), None)
        if not v:
            raise HTTPException(404, "Vendor not found")
        v["active"] = not v.get("active", True)
        state = "restored online" if v["active"] else "marked disrupted"
        log(s, f"Procurement: {name} {state}")
        save(s)
        return v


@r.post("/vendors")
def add_vendor(v: VendorCreate):
    from main import load, save, log, lock

    with lock:
        s = load()
        if any(x["name"].lower() == v.name.lower() for x in s["vendors"]):
            raise HTTPException(409, "Vendor already exists")
        entry = dict(v.model_dump(), active=True)
        s["vendors"].append(entry)
        log(s, f"Procurement: onboarded vendor {v.name} ({v.days}d lead, {v.reliability}% reliable)")
        save(s)
        return entry
