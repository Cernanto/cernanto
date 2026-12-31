# Copyright (c) 2026 Cernanto.
# SPDX-License-Identifier: Apache-2.0

"""Run inside the dedicated ERPNext site. Only create missing demo records."""

from datetime import date, timedelta
from pathlib import Path
import json
import os
import frappe
from frappe.permissions import add_permission
from frappe.desk.page.setup_wizard.setup_wizard import setup_complete

os.chdir(Path.cwd() / "sites")
frappe.init(site="frontend")
frappe.connect()
frappe.set_user("Administrator")
frappe.flags.mute_emails = True
frappe.conf.disable_telemetry = 1
frappe.conf.mute_emails = 1
today = date.today()
company = "Acme"
if not frappe.db.exists("Company", company):
    result = setup_complete(
        {
            "language": "English",
            "country": "Germany",
            "company_name": company,
            "company_abbr": "ACM",
            "currency": "EUR",
            "timezone": "Europe/Berlin",
            "full_name": "Acme Test",
            "email": "admin@acme.example.test",
            "fy_start_date": str(today.replace(month=1, day=1)),
            "fy_end_date": str(today.replace(month=12, day=31)),
            "chart_of_accounts": "Standard",
            "domain": "Distribution",
            "setup_demo": 0,
        }
    )
    if not frappe.db.exists("Company", company):
        raise RuntimeError("Company setup failed: " + str(result)[:350])
    frappe.db.commit()


def add(kind, name, fields, submit=False):
    if frappe.db.exists(kind, name):
        return frappe.get_doc(kind, name)
    doc = frappe.get_doc({"doctype": kind, **fields})
    doc.insert(set_name=name)
    if submit:
        doc.submit()
    return doc


def leaf(kind):
    return frappe.db.get_value(kind, {"is_group": 0}, "name")


vendor = add(
    "Supplier",
    "V-101",
    {
        "supplier_name": "Hafen Kaffee",
        "supplier_group": leaf("Supplier Group"),
        "supplier_type": "Company",
        "country": "Germany",
    },
)
customer = add(
    "Customer",
    "W-1",
    {
        "customer_name": "Wholesale One",
        "customer_group": leaf("Customer Group"),
        "customer_type": "Company",
        "territory": leaf("Territory"),
    },
)
for sku, title in [("ESPRESSO", "Espresso beans"), ("P001", "Desk pads")]:
    add(
        "Item",
        sku,
        {
            "item_code": sku,
            "item_name": title,
            "item_group": leaf("Item Group"),
            "stock_uom": "Nos",
            "is_stock_item": 1,
        },
    )

warehouse = frappe.db.get_value(
    "Warehouse", {"company": company, "is_group": 0, "disabled": 0}, "name"
)
assert warehouse
order = add(
    "Purchase Order",
    "CERN-PO-1043",
    {
        "supplier": vendor.name,
        "company": company,
        "currency": "EUR",
        "transaction_date": today,
        "schedule_date": today,
        "items": [
            {
                "item_code": "ESPRESSO",
                "qty": 60,
                "rate": 28.50,
                "warehouse": warehouse,
                "schedule_date": today,
            }
        ],
    },
    True,
)
if not frappe.db.exists("Purchase Receipt", "CERN-GR-2202"):
    from erpnext.buying.doctype.purchase_order.purchase_order import (
        make_purchase_receipt,
    )

    receipt = make_purchase_receipt(order.name)
    receipt.set_warehouse = warehouse
    receipt.insert(set_name="CERN-GR-2202")
    receipt.submit()
add(
    "Sales Order",
    "CERN-SO-170",
    {
        "customer": customer.name,
        "company": company,
        "currency": "EUR",
        "transaction_date": today,
        "delivery_date": today + timedelta(days=14),
        "items": [
            {
                "item_code": "P001",
                "qty": 100,
                "rate": 10,
                "warehouse": warehouse,
                "delivery_date": today + timedelta(days=14),
            }
        ],
    },
    True,
)

role = "Cernanto Reader"
add("Role", role, {"role_name": role, "desk_access": 0})
for kind in [
    "Purchase Order",
    "Purchase Receipt",
    "Sales Order",
    "Sales Invoice",
    "Supplier",
]:
    if not frappe.db.exists("Custom DocPerm", {"role": role, "parent": kind}):
        add_permission(kind, role, ptype="read")
if not vendor.get("email_id"):
    frappe.db.set_value(
        "Supplier", vendor.name, "email_id", "buchhaltung@hafenkaffee.example"
    )
reader = add(
    "User",
    "reader@acme.example.test",
    {
        "email": "reader@acme.example.test",
        "first_name": "Demo Reader",
        "send_welcome_email": 0,
        "roles": [{"role": role}],
    },
)
if not reader.api_key:
    from frappe.core.doctype.user.user import generate_keys

    generate_keys(reader.name)
    reader.reload()
frappe.db.commit()
print(
    "ACCOUNT="
    + json.dumps(
        {"apiKey": reader.api_key, "apiSecret": reader.get_password("api_secret")}
    )
)
frappe.destroy()
