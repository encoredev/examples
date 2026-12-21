import asyncio

import pytest
from encore import testing
from encore.storage import postgres
from fastapi.testclient import TestClient

from main import app, db, requested, worker

PATH = "/orders/1001/receipt"


def test_duplicate_jobs_keep_the_first_receipt():
    with TestClient(app) as client:
        response = client.post(PATH)
        assert response.status_code == 202
        [message] = testing.published(requested)
        assert response.json() == {"message_id": message.id}
        assert client.get(PATH).status_code == 404

        assert asyncio.run(testing.deliver(worker)) == 1
        receipt = client.get(PATH).json()
        assert receipt["order_id"] == 1001
        assert receipt["paid_cents"] == 2499

        assert client.post(PATH).status_code == 202
        assert asyncio.run(testing.deliver(worker)) == 1
        assert client.get(PATH).json() == receipt


def test_failed_write_can_be_retried_without_republishing():
    with TestClient(app) as client:
        assert client.post(PATH).status_code == 202
        # Remove the referenced order in this test's isolated database.
        asyncio.run(db.exec("DELETE FROM paid_orders WHERE id = 1001"))
        with pytest.raises(postgres.DatabaseError) as error:
            asyncio.run(testing.deliver(worker))
        assert error.value.code == postgres.ErrorCode.FOREIGN_KEY_VIOLATION
        assert client.get(PATH).status_code == 404

        asyncio.run(
            db.exec("INSERT INTO paid_orders (id, total_cents) VALUES (1001, 2499)")
        )
        assert asyncio.run(testing.deliver(worker)) == 1
        assert client.get(PATH).json()["paid_cents"] == 2499
        assert asyncio.run(testing.deliver(worker)) == 0


def test_only_paid_orders_can_queue_jobs():
    with TestClient(app) as client:
        assert client.post("/orders/999/receipt").status_code == 404
        assert client.post("/orders/0/receipt").status_code == 422
        assert not testing.published(requested)
