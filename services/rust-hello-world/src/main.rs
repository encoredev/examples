//! A minimal Encore service: one HTTP route that answers with a greeting.
//!
//!   ANY /{{name}}, ANY /{{name}}/*  answers "Hello from {{name}}!"

use axum::Router;

const SERVICE: &str = "{{name}}";

async fn greet() -> String {
    format!("Hello from {SERVICE}!\n")
}

#[tokio::main]
async fn main() -> Result<(), encore::Error> {
    // Every request the service receives, its /{{name}} prefix included,
    // answers the greeting.
    let app = Router::new().fallback(greet);

    // Serve the app where Encore assigns the service, tracing each request and
    // printing logs in Encore's format. On SIGTERM, finish the requests in
    // flight, then let Encore flush its telemetry before exiting.
    encore::run(app).await
}
