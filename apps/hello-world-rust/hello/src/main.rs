//! The hello service greets you by name.
//!
//!   GET /hello/{name}  answers {"message": "Hello, <name>!"}

use axum::extract::Path;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;

#[derive(Serialize)]
struct Greeting {
    message: String,
}

async fn greet(Path(name): Path<String>) -> Json<Greeting> {
    Json(Greeting {
        message: format!("Hello, {name}!"),
    })
}

#[tokio::main]
async fn main() -> Result<(), encore::Error> {
    let app = Router::new().route("/hello/{name}", get(greet));

    // Serve the app where Encore assigns the service, tracing each request and
    // printing logs in Encore's format. On SIGTERM, finish the requests in
    // flight, then let Encore flush its telemetry before exiting.
    encore::run(app).await
}
