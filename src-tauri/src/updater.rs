use crate::local_ai::{detect_system_proxy, LocalAiState};
use serde::Serialize;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::Mutex;

pub struct UpdaterState {
    pending: Mutex<Option<Update>>,
}

impl Default for UpdaterState {
    fn default() -> Self {
        Self {
            pending: Mutex::new(None),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckPayload {
    pub current_version: String,
    pub available: bool,
    pub version: Option<String>,
    pub date: Option<String>,
    pub body: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgressPayload<'a> {
    stage: &'a str,
    percent: u8,
    downloaded_mb: f64,
    total_mb: f64,
    detail: &'a str,
}

fn emit_update_progress(
    app: &AppHandle,
    stage: &str,
    percent: u8,
    downloaded_mb: f64,
    total_mb: f64,
    detail: &str,
) {
    let payload = UpdateProgressPayload {
        stage,
        percent,
        downloaded_mb,
        total_mb,
        detail,
    };
    if let Ok(json) = serde_json::to_string(&payload) {
        if let Some(win) = app.get_webview_window("main") {
            let js = format!(
                "window.dispatchEvent(new CustomEvent('qmx:update-progress', {{ detail: {json} }}));"
            );
            let _ = win.eval(&js);
        }
    }
}

fn build_updater(app: &AppHandle) -> Result<tauri_plugin_updater::Updater, String> {
    let mut builder = app.updater_builder().timeout(Duration::from_secs(25));
    if let Some(proxy_str) = detect_system_proxy() {
        if let Ok(proxy_url) = tauri::Url::parse(&proxy_str) {
            builder = builder.proxy(proxy_url);
        }
    }
    builder
        .build()
        .map_err(|e| format!("初始化更新引擎失败: {e}"))
}

#[tauri::command]
pub async fn qmx_updater_check(
    app: AppHandle,
    state: State<'_, UpdaterState>,
) -> Result<UpdateCheckPayload, String> {
    let current_version = app.package_info().version.to_string();
    let updater = build_updater(&app)?;
    let update = updater
        .check()
        .await
        .map_err(|e| format!("检查更新失败（请确认网络或系统代理可访问 GitHub）：{e}"))?;

    if let Some(upd) = update {
        let payload = UpdateCheckPayload {
            current_version,
            available: true,
            version: Some(upd.version.clone()),
            date: upd.date.map(|d| d.to_string()),
            body: upd.body.clone(),
        };
        let mut guard = state.pending.lock().await;
        *guard = Some(upd);
        Ok(payload)
    } else {
        let mut guard = state.pending.lock().await;
        *guard = None;
        Ok(UpdateCheckPayload {
            current_version,
            available: false,
            version: None,
            date: None,
            body: None,
        })
    }
}

#[tauri::command]
pub async fn qmx_updater_install(
    app: AppHandle,
    state: State<'_, UpdaterState>,
) -> Result<(), String> {
    let update = {
        let mut guard = state.pending.lock().await;
        guard.take()
    };

    let update = match update {
        Some(u) => u,
        None => {
            let updater = build_updater(&app)?;
            updater
                .check()
                .await
                .map_err(|e| format!("重新获取更新信息失败: {e}"))?
                .ok_or_else(|| "当前已是最新版本".to_string())?
        }
    };

    let target_ver = update.version.clone();
    emit_update_progress(
        &app,
        "downloading",
        0,
        0.0,
        0.0,
        &format!("正在连接并下载 v{target_ver}…"),
    );

    let app_for_progress = app.clone();
    let app_for_finish = app.clone();
    let mut downloaded: u64 = 0;
    let mut last_emit = Instant::now() - Duration::from_secs(1);

    // Release any running local llama-server GPU process cleanly before Windows NSIS installer runs
    app.state::<LocalAiState>().shutdown();

    update
        .download_and_install(
            move |chunk_len, content_len| {
                downloaded = downloaded.saturating_add(chunk_len as u64);
                let total = content_len.unwrap_or(0);
                let now = Instant::now();
                if now.duration_since(last_emit) >= Duration::from_millis(120)
                    || (total > 0 && downloaded >= total)
                {
                    last_emit = now;
                    let dl_mb = (downloaded as f64) / (1024.0 * 1024.0);
                    let tot_mb = (total as f64) / (1024.0 * 1024.0);
                    let pct = if total > 0 {
                        ((downloaded as f64 / total as f64) * 100.0).min(100.0) as u8
                    } else {
                        0
                    };
                    let detail = if total > 0 {
                        format!("正在下载 v{target_ver}：{dl_mb:.2} / {tot_mb:.2} MB ({pct}%)")
                    } else {
                        format!("正在下载 v{target_ver}：{dl_mb:.2} MB")
                    };
                    emit_update_progress(
                        &app_for_progress,
                        "downloading",
                        pct,
                        (dl_mb * 100.0).round() / 100.0,
                        (tot_mb * 100.0).round() / 100.0,
                        &detail,
                    );
                }
            },
            move || {
                emit_update_progress(
                    &app_for_finish,
                    "installing",
                    100,
                    0.0,
                    0.0,
                    "Ed25519 签名校验通过，正在启动安装程序并自动重启…",
                );
            },
        )
        .await
        .map_err(|e| format!("下载或安装更新失败: {e}"))?;

    emit_update_progress(
        &app,
        "restarting",
        100,
        0.0,
        0.0,
        "更新完成，正在重启 Qmarkdownx…",
    );
    app.restart();
}
