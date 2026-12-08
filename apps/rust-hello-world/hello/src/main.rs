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
async fn main() {
    // Fail at startup if Encore's runtime config is missing.
    encore::initialize();
    // `log` records print in Encore's log format, for `encore run` and the
    // dashboard to show.
    log::set_logger(encore::telemetry::log::logger()).expect("install logger");
    log::set_max_level(log::LevelFilter::Info);

    let app = Router::new().route("/hello/{name}", get(greet));

    let addr = listen_addr();
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("bind listener");
    log::info!(addr:% = addr; "listening");

    // On SIGTERM, finish the requests in flight, then let Encore flush its
    // telemetry before exiting.
    axum::serve(listener, app)
        .with_graceful_shutdown(encore::shutdown::signal())
        .await
        .expect("serve");
    std::process::exit(encore::shutdown::drained().await.code());
}

/// Where to serve. Encore's local run supplies `ENCORE_LISTEN_ADDR`; run on its
/// own, this falls back to `PORT` and then to 8080.
fn listen_addr() -> String {
    match std::env::var("ENCORE_LISTEN_ADDR") {
        Ok(addr) if !addr.is_empty() => addr,
        _ => {
            let port = std::env::var("PORT").unwrap_or_else(|_| "8080".to_string());
            format!("127.0.0.1:{port}")
        }
    }
}
