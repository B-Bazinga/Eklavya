//! The way to Sarvam. The page asks, this program connects and adds the key,
//! so the key is never in the page.

use std::{
    collections::HashMap,
    sync::Mutex,
    time::Duration,
};

use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use tauri::{
    State,
    ipc::{Channel, InvokeBody, InvokeResponseBody, Request},
};
use reqwest::header::{ACCEPT_ENCODING, HeaderMap};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::tungstenite::{self, Message, client::IntoClientRequest, http::HeaderValue};

const KEY: &str = "api-subscription-key";

/// Everything the app uses, and nothing else.
fn known(path: &str) -> bool {
    let bare = path.split('?').next().unwrap_or("");
    let calls = ["/v2/chat/completions", "/v2/embeddings", "/v2/systemone", "/translate", "/text-lid"];
    calls.contains(&bare) || (bare.starts_with("/doc-ai/v1/job/") && !bare.contains(".."))
}
fn known_socket(path: &str) -> bool {
    ["/text-to-speech/ws?", "/speech-to-text-realtime/ws?"].iter().any(|p| path.starts_with(p))
}

/// Where Sarvam is. A debug build can be pointed at the stand-in.
fn target() -> String {
    #[cfg(debug_assertions)]
    if let Ok(other) = std::env::var("EKLAVYA_TARGET") {
        return other;
    }
    "https://api.sarvam.ai".into()
}

pub struct Wire {
    http: reqwest::Client,
    pub key: Mutex<String>,
    calls: Mutex<HashMap<u32, oneshot::Sender<()>>>,
    sockets: Mutex<HashMap<u32, mpsc::UnboundedSender<Message>>>,
}

impl Wire {
    pub fn new(key: String) -> Self {
        // One client for all calls: its connection stays open, so only the first call pays for it.
        // Answers are wanted as they are, so that words arrive one by one. Document AI packs its answer if that is not
        // said, and if something comes packed all the same, the client unpacks it.
        let plain = HeaderMap::from_iter([(ACCEPT_ENCODING, HeaderValue::from_static("identity"))]);
        let http = reqwest::Client::builder()
            .default_headers(plain)
            .connect_timeout(Duration::from_secs(8))
            .pool_idle_timeout(Duration::from_secs(300))
            .tcp_nodelay(true)
            .build()
            .expect("Windows has TLS");
        Self { http, key: Mutex::new(key), calls: Mutex::default(), sockets: Mutex::default() }
    }
}

type Pipe = Channel<InvokeResponseBody>;
fn tell(pipe: &Pipe, what: serde_json::Value) -> bool {
    pipe.send(InvokeResponseBody::Json(what.to_string())).is_ok()
}

/// One call. Its answer comes in pieces, as soon as they are there: first `{status, type}`, then bytes, then `{end}`.
#[tauri::command]
pub async fn call(id: u32, method: String, path: String, kind: Option<String>, body: Option<String>, pipe: Pipe, wire: State<'_, Wire>) -> Result<(), String> {
    run(id, method, path, kind, body.map(String::into_bytes), pipe, wire).await
}

/// The same with a file. Its bytes are the message itself, so they are not turned into text on the way.
#[tauri::command]
pub async fn upload(request: Request<'_>, wire: State<'_, Wire>) -> Result<serde_json::Value, String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("No file".into()) };
    let head = |name: &str| request.headers().get(name).and_then(|v| v.to_str().ok()).unwrap_or("").to_owned();
    let (path, kind) = (head("x-path"), head("x-kind"));
    if !known(&path) {
        return Err("Unknown address".into());
    }
    let key = wire.key.lock().unwrap().clone();
    let reply = wire.http.post(target() + &path).header(KEY, key).header("content-type", kind).body(bytes.clone()).send().await.map_err(|e| e.to_string())?;
    let status = reply.status().as_u16();
    Ok(json!({ "status": status, "text": reply.text().await.map_err(|e| e.to_string())? }))
}

async fn run(id: u32, method: String, path: String, kind: Option<String>, body: Option<Vec<u8>>, pipe: Pipe, wire: State<'_, Wire>) -> Result<(), String> {
    if !known(&path) {
        return Err("Unknown address".into());
    }
    let (stop, mut stopped) = oneshot::channel();
    wire.calls.lock().unwrap().insert(id, stop);
    let key = wire.key.lock().unwrap().clone();
    let method = if method == "POST" { reqwest::Method::POST } else { reqwest::Method::GET };
    let mut ask = wire.http.request(method, target() + &path).header(KEY, key);
    if let Some(kind) = kind {
        ask = ask.header("content-type", kind);
    }
    if let Some(body) = body {
        ask = ask.body(body);
    }
    let work = async {
        let reply = ask.send().await?;
        let kind = reply.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").to_owned();
        let after = reply.headers().get("retry-after").and_then(|v| v.to_str().ok()).unwrap_or("").to_owned();
        tell(&pipe, json!({ "status": reply.status().as_u16(), "type": kind, "after": after }));
        let mut pieces = reply.bytes_stream();
        while let Some(piece) = pieces.next().await {
            if pipe.send(InvokeResponseBody::Raw(piece?.to_vec())).is_err() {
                break;
            }
        }
        Ok::<_, reqwest::Error>(())
    };
    // Dropping the work closes its stream, so nobody pays for words that no one will hear.
    let result = tokio::select! {
        r = work => r.map_err(|e| e.without_url().to_string()),
        _ = &mut stopped => Ok(()),
    };
    wire.calls.lock().unwrap().remove(&id);
    tell(&pipe, json!({ "end": true, "error": result.err() }));
    Ok(())
}

#[tauri::command]
pub fn stop(id: u32, wire: State<'_, Wire>) {
    if let Some(stop) = wire.calls.lock().unwrap().remove(&id) {
        let _ = stop.send(());
    }
}

/// A socket for hearing or speaking: `{open}`, then its messages as `{text}`, then `{closed}`.
#[tauri::command]
pub async fn socket(id: u32, path: String, pipe: Pipe, wire: State<'_, Wire>) -> Result<(), String> {
    if !known_socket(&path) {
        return Err("Unknown address".into());
    }
    let (say, mut said) = mpsc::unbounded_channel();
    wire.sockets.lock().unwrap().insert(id, say);
    let key = wire.key.lock().unwrap().clone();
    let result = talk(&path, &key, &pipe, &mut said).await;
    wire.sockets.lock().unwrap().remove(&id);
    // A refused handshake has a status, from which the page knows whether it is the key.
    let status = match &result {
        Err(tungstenite::Error::Http(reply)) => reply.status().as_u16(),
        _ => 0,
    };
    tell(&pipe, json!({ "closed": true, "status": status }));
    Ok(())
}

async fn talk(path: &str, key: &str, pipe: &Pipe, said: &mut mpsc::UnboundedReceiver<Message>) -> Result<(), tungstenite::Error> {
    let mut ask = (target().replacen("http", "ws", 1) + path).into_client_request()?;
    ask.headers_mut().insert(KEY, HeaderValue::from_str(key).unwrap_or(HeaderValue::from_static("")));
    let connecting = tokio_tungstenite::connect_async_with_config(ask, None, true);
    let (ws, _) = tokio::time::timeout(Duration::from_secs(8), connecting).await.map_err(|_| tungstenite::Error::ConnectionClosed)??;
    tell(pipe, json!({ "open": true }));
    let (mut to, mut from) = ws.split();
    loop {
        tokio::select! {
            next = said.recv() => match next {
                Some(Message::Close(_)) | None => return to.send(Message::Close(None)).await,
                Some(message) => to.send(message).await?,
            },
            next = from.next() => match next {
                Some(Ok(Message::Text(text))) => if !tell(pipe, json!({ "text": text.as_str() })) { return Ok(()) },
                Some(Ok(Message::Close(_))) | None => return Ok(()),
                Some(Ok(_)) => {}
                Some(Err(e)) => return Err(e),
            },
        }
    }
}

/// Several messages at once: while one batch is on its way the page collects the next, which also keeps their order.
#[tauri::command]
pub fn say(id: u32, texts: Vec<String>, wire: State<'_, Wire>) {
    if let Some(say) = wire.sockets.lock().unwrap().get(&id) {
        for text in texts {
            let _ = say.send(Message::text(text));
        }
    }
}

#[tauri::command]
pub fn hang_up(id: u32, wire: State<'_, Wire>) {
    if let Some(say) = wire.sockets.lock().unwrap().remove(&id) {
        let _ = say.send(Message::Close(None));
    }
}

/// The page was loaded again, so nobody waits for its old calls and sockets.
pub fn forget(wire: &Wire) {
    wire.calls.lock().unwrap().clear();
    wire.sockets.lock().unwrap().clear();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_addresses() {
        assert!(known("/v2/chat/completions"));
        assert!(known("/doc-ai/v1/job/a%201/results?cursor=x"));
        assert!(!known("/v2/chat/completions/../../keys"));
        assert!(!known("/doc-ai/v1/job/../../../keys"));
        assert!(!known("@evil.example/"));
        assert!(!known(".evil.example/v2/embeddings"));
        assert!(known_socket("/text-to-speech/ws?model=x"));
        assert!(!known_socket("/other/ws?model=x"));
    }
}
