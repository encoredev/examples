"""Queue receipt requests in FastAPI and save one receipt per order."""

from datetime import datetime
from typing import Annotated

import encore
from encore import pubsub
from encore.storage import postgres
from fastapi import FastAPI, HTTPException, Path
from pydantic import BaseModel

app = FastAPI()
db = postgres.Database("orders", migrations="./migrations")
OrderID = Annotated[int, Path(ge=1, le=2_147_483_647)]


class ReceiptRequest(BaseModel):
    order_id: int
    paid_cents: int


class Receipt(ReceiptRequest):
    created_at: datetime


requested = pubsub.Topic[ReceiptRequest]("receipt-requested")


@app.post("/orders/{order_id}/receipt", status_code=202)
async def request_receipt(order_id: OrderID) -> dict[str, str]:
    order = await db.query(
        "SELECT total_cents FROM paid_orders WHERE id = $1", order_id
    ).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Paid order not found")

    job = ReceiptRequest(order_id=order_id, paid_cents=order["total_cents"])
    return {"message_id": await requested.publish(job)}


async def record_receipt(message: pubsub.Message[ReceiptRequest]) -> None:
    # A retry can arrive after the write succeeded but before acknowledgement.
    # Let other database errors propagate so the broker can retry the job.
    await db.exec(
        """INSERT INTO receipts (order_id, paid_cents) VALUES ($1, $2)
           ON CONFLICT (order_id) DO NOTHING""",
        message.data.order_id,
        message.data.paid_cents,
    )


worker = pubsub.Subscription[ReceiptRequest](
    requested, "record-receipt", handler=record_receipt
)


@app.get("/orders/{order_id}/receipt")
async def get_receipt(order_id: OrderID) -> Receipt:
    row = await db.query(
        "SELECT order_id, paid_cents, created_at FROM receipts WHERE order_id = $1",
        order_id,
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Receipt not found")
    return Receipt(**row)


if __name__ == "__main__":
    encore.run(app)
