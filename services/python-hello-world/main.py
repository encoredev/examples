"""A minimal Encore service: one HTTP route that answers with a greeting.

GET /{{name}}, GET /{{name}}/...  answers "Hello from {{name}}!"
"""

import encore
from fastapi import APIRouter, FastAPI
from fastapi.responses import PlainTextResponse

SERVICE = "{{name}}"

# The service receives the full path, its /{{name}} prefix included.
router = APIRouter(prefix=f"/{SERVICE}")


@router.api_route("", methods=["GET", "HEAD"], response_class=PlainTextResponse)
@router.api_route(
    "/{rest:path}", methods=["GET", "HEAD"], response_class=PlainTextResponse
)
async def greet() -> str:
    return f"Hello from {SERVICE}!\n"


# No interactive docs, so every path under /{{name}} answers the greeting.
app = FastAPI(title=SERVICE, openapi_url=None)
app.include_router(router)


if __name__ == "__main__":
    # Serve the app where Encore assigns the service, on Encore's HTTP server:
    # each request is traced, and the service shuts down gracefully with Encore.
    encore.run(app)
