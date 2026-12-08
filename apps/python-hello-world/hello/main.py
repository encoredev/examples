"""The hello service greets you by name.

GET /hello/{name}  answers {"message": "Hello, <name>!"}
"""

import logging

import encore
from encore.logs import StructuredLogHandler
from fastapi import FastAPI
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO, handlers=[StructuredLogHandler()])


class Greeting(BaseModel):
    message: str


app = FastAPI(
    title="hello",
    docs_url="/hello/docs",
    redoc_url=None,
    openapi_url="/hello/openapi.json",
)


@app.get("/hello/{name}")
async def greet(name: str) -> Greeting:
    return Greeting(message=f"Hello, {name}!")


if __name__ == "__main__":
    # Serve the app where Encore assigns the service, tracing each request.
    encore.run(app)
