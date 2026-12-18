"""Queue an order export and serve the CSV when the subscriber has written it."""

import csv
from io import StringIO
from uuid import uuid4

import encore
from encore import pubsub
from encore.storage import objects
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

exports = objects.Bucket("{{kebab}}-exports")
requested = pubsub.Topic[pubsub.JSON]("{{kebab}}-export-requested")


async def request_export(request: Request) -> JSONResponse:
    export_id = str(uuid4())
    await requested.publish(export_id)
    return JSONResponse({"id": export_id}, status_code=202)


async def write_csv(message: pubsub.Message[pubsub.JSON]) -> None:
    # Replace these sample orders with a query against your own data.
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(["order_id", "total_cents"])
    writer.writerows([(1001, 2499), (1002, 1500)])

    try:
        await exports.upload(
            f"{message.data}.csv",
            output.getvalue().encode(),
            content_type="text/csv",
            if_not_exists=True,
        )
    except objects.PreconditionFailed:
        # A previous delivery already wrote the file for this export.
        pass


generate = pubsub.Subscription[pubsub.JSON](
    requested, "{{kebab}}-write-csv", handler=write_csv
)


async def download(request: Request) -> Response:
    export_id = request.path_params["export_id"]
    try:
        file = await exports.download(f"{export_id}.csv")
    except objects.ObjectNotFound:
        return JSONResponse({"detail": "Export not found"}, status_code=404)
    return Response(await file.read(), media_type="text/csv")


app = Starlette(
    routes=[
        Route("/{{name}}/exports", request_export, methods=["POST"]),
        Route("/{{name}}/exports/{export_id:uuid}", download),
    ]
)

if __name__ == "__main__":
    encore.run(app)
