import asyncio

from encore import testing
from starlette.testclient import TestClient

from main import app, exports, generate, requested

PATH = "/{{name}}/exports"


def test_export_becomes_available_after_delivery():
    with TestClient(app) as client:
        response = client.post(PATH)
        assert response.status_code == 202
        export_id = response.json()["id"]
        [message] = testing.published(requested)
        assert message.data == export_id
        assert client.get(f"{PATH}/{export_id}").status_code == 404

        assert asyncio.run(testing.deliver(generate)) == 1
        result = client.get(f"{PATH}/{export_id}")
        assert result.status_code == 200
        assert result.text.splitlines() == [
            "order_id,total_cents",
            "1001,2499",
            "1002,1500",
        ]


def test_redelivery_keeps_an_existing_export():
    with TestClient(app) as client:
        export_id = client.post(PATH).json()["id"]
        # The file was saved, but the broker missed the acknowledgement.
        asyncio.run(exports.upload(f"{export_id}.csv", b"original"))
        assert asyncio.run(testing.deliver(generate)) == 1
        assert client.get(f"{PATH}/{export_id}").content == b"original"
