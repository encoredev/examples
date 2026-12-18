//! Save a snapshot of a paid order in a private bucket.

use axum::{Json, Router, http::StatusCode, routing::get};
use encore::objects::{Bucket, Error};
use serde_json::{Value, json};

static RECEIPTS: Bucket = Bucket::new("{{kebab}}-receipts");
const KEY: &str = "orders/1001.json";

// Stand in for an existing order handler.
async fn order() -> Json<Value> {
    Json(json!({ "id": "1001", "status": "paid", "total_cents": 2499 }))
}

async fn save_receipt() -> Result<StatusCode, StatusCode> {
    let Json(data) = order().await;
    // Check and write in one operation so concurrent requests can't overwrite a receipt.
    RECEIPTS
        .upload(KEY, data.to_string())
        .content_type("application/json")
        .not_exists()
        .await
        .map_err(|err| match err {
            Error::PreconditionFailed => StatusCode::CONFLICT,
            _ => StatusCode::BAD_GATEWAY,
        })?;
    Ok(StatusCode::CREATED)
}

async fn read_receipt() -> Result<Json<Value>, StatusCode> {
    let file = RECEIPTS.download(KEY).await.map_err(|err| match err {
        Error::NotFound => StatusCode::NOT_FOUND,
        _ => StatusCode::BAD_GATEWAY,
    })?;
    let bytes = file.bytes().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    serde_json::from_slice(&bytes)
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

#[tokio::main]
async fn main() -> Result<(), encore::Error> {
    let orders = Router::new()
        .route("/orders/1001", get(order))
        .route("/orders/1001/receipt", get(read_receipt).put(save_receipt));
    let app = Router::new().nest("/{{name}}", orders);
    encore::run(app).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[encore::test]
    async fn a_receipt_is_available_only_after_saving() {
        assert_eq!(read_receipt().await.unwrap_err(), StatusCode::NOT_FOUND);
        assert_eq!(save_receipt().await.unwrap(), StatusCode::CREATED);
        assert_eq!(read_receipt().await.unwrap().0, order().await.0);
    }

    #[encore::test]
    async fn a_second_write_preserves_the_original_receipt() {
        let original = json!({ "id": "1001", "status": "paid", "total_cents": 1599 });
        RECEIPTS.upload(KEY, original.to_string()).await.unwrap();

        assert_eq!(save_receipt().await.unwrap_err(), StatusCode::CONFLICT);
        assert_eq!(read_receipt().await.unwrap().0, original);
    }
}
