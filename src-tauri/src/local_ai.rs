use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const LLAMA_TAG: &str = "b13304";
const LLAMA_VULKAN_URL: &str =
    "https://github.com/ggml-org/llama.cpp/releases/download/b13304/llama-b13304-bin-win-vulkan-x64.zip";
const LLAMA_CPU_URL: &str =
    "https://github.com/ggml-org/llama.cpp/releases/download/b13304/llama-b13304-bin-win-cpu-x64.zip";

#[derive(Clone)]
struct BuiltinModelSpec {
    id: &'static str,
    name: &'static str,
    filename: &'static str,
    hf_repo: &'static str,
    hf_rel_path: &'static str,
    approx_mb: u32,
}

const BUILTIN_MODELS: &[BuiltinModelSpec] = &[
    BuiltinModelSpec {
        id: "q4_k_m",
        name: "Qmarkdownx-FIM-0.5B (Q4_K_M · 极速轻量)",
        filename: "Qmarkdownx-FIM-0.5B-Q4_K_M.gguf",
        hf_repo: "QIXIANG-259/Qmarkdownx-FIM-0.5B",
        hf_rel_path: "gguf/Qmarkdownx-FIM-0.5B-Q4_K_M.gguf",
        approx_mb: 398,
    },
    BuiltinModelSpec {
        id: "q8_0",
        name: "Qmarkdownx-FIM-0.5B (Q8_0 · 轻量无损)",
        filename: "Qmarkdownx-FIM-0.5B-Q8_0.gguf",
        hf_repo: "QIXIANG-259/Qmarkdownx-FIM-0.5B",
        hf_rel_path: "gguf/Qmarkdownx-FIM-0.5B-Q8_0.gguf",
        approx_mb: 531,
    },
    BuiltinModelSpec {
        id: "1.5b_q4_k_m",
        name: "Qmarkdownx-FIM-1.5B (Q4_K_M · 推荐高精度)",
        filename: "Qmarkdownx-FIM-1.5B-Q4_K_M.gguf",
        hf_repo: "QIXIANG-259/Qmarkdownx-FIM-1.5B",
        hf_rel_path: "gguf/Qmarkdownx-FIM-1.5B-Q4_K_M.gguf",
        approx_mb: 986,
    },
    BuiltinModelSpec {
        id: "1.5b_q8_0",
        name: "Qmarkdownx-FIM-1.5B (Q8_0 · 1.5B 满血精度)",
        filename: "Qmarkdownx-FIM-1.5B-Q8_0.gguf",
        hf_repo: "QIXIANG-259/Qmarkdownx-FIM-1.5B",
        hf_rel_path: "gguf/Qmarkdownx-FIM-1.5B-Q8_0.gguf",
        approx_mb: 1650,
    },
];

const IDLE_UNLOAD_SECS: u64 = 600; // 10 minutes without completions -> free GPU VRAM automatically

pub struct LocalAiState {
    inner: Mutex<ServerHandle>,
}

struct ServerHandle {
    child: Option<Child>,
    port: Option<u16>,
    active_model_id: Option<String>,
    backend: Option<String>,
    active_cancel: Option<tokio::sync::oneshot::Sender<()>>,
    last_used: Instant,
    watchdog_gen: u64,
}

impl Default for LocalAiState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(ServerHandle {
                child: None,
                port: None,
                active_model_id: None,
                backend: None,
                active_cancel: None,
                last_used: Instant::now(),
                watchdog_gen: 0,
            }),
        }
    }
}

impl LocalAiState {
    pub fn cancel_inflight(&self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(tx) = guard.active_cancel.take() {
                let _ = tx.send(());
            }
        }
    }

    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(tx) = guard.active_cancel.take() {
                let _ = tx.send(());
            }
            if let Some(mut child) = guard.child.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
            guard.port = None;
            guard.active_model_id = None;
            guard.backend = None;
            guard.watchdog_gen = guard.watchdog_gen.wrapping_add(1);
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfoPayload {
    pub id: String,
    pub name: String,
    pub filename: String,
    pub size_mb: u32,
    pub downloaded: bool,
    pub path: String,
    pub custom: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalAiStatusPayload {
    pub engine_installed: bool,
    pub running: bool,
    pub has_gpu: bool,
    pub port: Option<u16>,
    pub active_model_id: Option<String>,
    pub backend: Option<String>,
    pub models_dir: String,
    pub models: Vec<ModelInfoPayload>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteResultPayload {
    pub text: String,
    pub latency_ms: u64,
    pub cancelled: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressEventPayload<'a> {
    stage: &'a str,
    percent: u8,
    downloaded_mb: f64,
    total_mb: f64,
    detail: &'a str,
}

fn data_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
    Ok(dir)
}

fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = data_root(app)?.join("models");
    fs::create_dir_all(&dir).map_err(|e| format!("创建模型目录失败: {e}"))?;
    Ok(dir)
}

fn engine_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = data_root(app)?.join("bin").join(format!("llama-{LLAMA_TAG}"));
    fs::create_dir_all(&dir).map_err(|e| format!("创建推理引擎目录失败: {e}"))?;
    Ok(dir)
}

fn llama_server_exe(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(engine_dir(app)?.join("llama-server.exe"))
}

fn emit_progress(app: &AppHandle, stage: &str, percent: u8, downloaded_mb: f64, total_mb: f64, detail: &str) {
    let payload = ProgressEventPayload {
        stage,
        percent,
        downloaded_mb,
        total_mb,
        detail,
    };
    if let Ok(json) = serde_json::to_string(&payload) {
        if let Some(win) = app.get_webview_window("main") {
            let js = format!(
                "window.dispatchEvent(new CustomEvent('qmx:ai-progress', {{ detail: {json} }}));"
            );
            let _ = win.eval(&js);
        }
    }
}

pub(crate) fn detect_system_proxy() -> Option<String> {
    for key in ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"] {
        if let Ok(val) = std::env::var(key) {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(key) =
            hkcu.open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings")
        {
            let enabled: u32 = key.get_value("ProxyEnable").unwrap_or(0);
            if enabled == 1 {
                if let Ok(server) = key.get_value::<String, _>("ProxyServer") {
                    let s = server.trim();
                    if !s.is_empty() {
                        // Handle either "127.0.0.1:7897" or "http=127.0.0.1:7897;https=127.0.0.1:7897"
                        let picked = if s.contains('=') {
                            s.split(';')
                                .find_map(|part| {
                                    part.strip_prefix("https=").or_else(|| part.strip_prefix("http="))
                                })
                                .unwrap_or(s)
                        } else {
                            s
                        };
                        let url = if picked.starts_with("http://") || picked.starts_with("https://") {
                            picked.to_string()
                        } else {
                            format!("http://{picked}")
                        };
                        return Some(url);
                    }
                }
            }
        }
    }
    None
}

fn build_download_client() -> Result<reqwest::Client, String> {
    let mut builder = reqwest::Client::builder()
        .user_agent("Qmarkdownx-Desktop/0.3")
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(1800));
    if let Some(proxy_url) = detect_system_proxy() {
        if let Ok(proxy) = reqwest::Proxy::all(&proxy_url) {
            builder = builder.proxy(proxy);
        }
    }
    builder.build().map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))
}

fn build_local_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("初始化本地客户端失败: {e}"))
}

async fn download_with_progress(
    app: &AppHandle,
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    stage: &str,
    label: &str,
) -> Result<(), String> {
    let part = dest.with_extension(format!(
        "{}.part",
        dest.extension().and_then(|s| s.to_str()).unwrap_or("tmp")
    ));

    let existing_len = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    let mut req = client.get(url);
    if existing_len > 0 {
        req = req.header(reqwest::header::RANGE, format!("bytes={existing_len}-"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("请求 {label} 失败: {e}"))?;

    let status = resp.status();
    let (resuming, total_bytes) = if status == reqwest::StatusCode::PARTIAL_CONTENT {
        let content_len = resp.content_length().unwrap_or(0);
        (true, existing_len + content_len)
    } else if status.is_success() {
        (false, resp.content_length().unwrap_or(0))
    } else if status == reqwest::StatusCode::RANGE_NOT_SATISFIABLE && existing_len > 0 {
        // Already downloaded completely in .part
        fs::rename(&part, dest).map_err(|e| format!("重命名文件失败: {e}"))?;
        return Ok(());
    } else {
        return Err(format!("下载 {label} 返回 HTTP {status}"));
    };

    let mut file = if resuming {
        tokio::fs::OpenOptions::new()
            .append(true)
            .open(&part)
            .await
            .map_err(|e| format!("续传打开文件失败: {e}"))?
    } else {
        tokio::fs::File::create(&part)
            .await
            .map_err(|e| format!("创建临时文件失败: {e}"))?
    };

    let mut downloaded: u64 = if resuming { existing_len } else { 0 };
    let mut stream = resp.bytes_stream();
    let mut last_emit = Instant::now() - Duration::from_secs(1);

    use tokio::io::AsyncWriteExt;
    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("下载 {label} 流中断: {e}"))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("写入 {label} 失败: {e}"))?;
        downloaded += chunk.len() as u64;

        if last_emit.elapsed() >= Duration::from_millis(120) {
            let dl_mb = downloaded as f64 / (1024.0 * 1024.0);
            let tot_mb = total_bytes as f64 / (1024.0 * 1024.0);
            let pct = if total_bytes > 0 {
                ((downloaded as f64 / total_bytes as f64) * 100.0).min(99.0) as u8
            } else {
                10
            };
            let detail = if total_bytes > 0 {
                format!("{label} {dl_mb:.0} / {tot_mb:.0} MB")
            } else {
                format!("{label} {dl_mb:.0} MB")
            };
            emit_progress(app, stage, pct, dl_mb, tot_mb, &detail);
            last_emit = Instant::now();
        }
    }

    file.flush()
        .await
        .map_err(|e| format!("刷盘 {label} 失败: {e}"))?;
    drop(file);

    if dest.exists() {
        let _ = fs::remove_file(dest);
    }
    fs::rename(&part, dest).map_err(|e| format!("落盘 {label} 失败: {e}"))?;

    let final_mb = downloaded as f64 / (1024.0 * 1024.0);
    emit_progress(app, stage, 100, final_mb, final_mb, &format!("{label} 下载完成"));
    Ok(())
}

fn extract_llama_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    let f = fs::File::open(zip_path).map_err(|e| format!("打开引擎压缩包失败: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(f).map_err(|e| format!("解析引擎压缩包失败: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| format!("读取压缩条目失败: {e}"))?;
        if entry.is_dir() {
            continue;
        }
        let Some(name) = Path::new(entry.name())
            .file_name()
            .and_then(|s| s.to_str())
            .map(|s| s.to_string())
        else {
            continue;
        };
        let lower = name.to_ascii_lowercase();
        // Only extract llama-server.exe and required shared DLLs (keeps disk clean ~30 MB)
        if lower == "llama-server.exe" || lower.ends_with(".dll") {
            let out_path = dest_dir.join(&name);
            let mut out_f =
                fs::File::create(&out_path).map_err(|e| format!("写出 {name} 失败: {e}"))?;
            io::copy(&mut entry, &mut out_f).map_err(|e| format!("解压 {name} 失败: {e}"))?;
        }
    }
    if !dest_dir.join("llama-server.exe").is_file() {
        return Err("压缩包中未找到 llama-server.exe".to_string());
    }
    Ok(())
}

fn is_valid_gguf(path: &Path) -> bool {
    let Ok(meta) = fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() || meta.len() < 50 * 1024 * 1024 {
        return false;
    }
    let Ok(mut f) = fs::File::open(path) else {
        return false;
    };
    let mut magic = [0u8; 4];
    use std::io::Read;
    f.read_exact(&mut magic).is_ok() && &magic == b"GGUF"
}

fn build_model_list(mdir: &Path) -> Vec<ModelInfoPayload> {
    let mut list = Vec::new();
    let mut known_files = std::collections::HashSet::new();

    for spec in BUILTIN_MODELS {
        let p = mdir.join(spec.filename);
        let meta = fs::metadata(&p).ok();
        let downloaded = is_valid_gguf(&p);
        let size_mb = meta
            .map(|m| (m.len() as f64 / 1_000_000.0).round() as u32)
            .unwrap_or(spec.approx_mb);
        known_files.insert(spec.filename.to_ascii_lowercase());
        list.push(ModelInfoPayload {
            id: spec.id.to_string(),
            name: spec.name.to_string(),
            filename: spec.filename.to_string(),
            size_mb,
            downloaded,
            path: p.to_string_lossy().to_string(),
            custom: false,
        });
    }

    // Also discover any user-imported .gguf files inside models_dir
    if let Ok(rd) = fs::read_dir(mdir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let Some(fname) = p.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            let lower = fname.to_ascii_lowercase();
            if !lower.ends_with(".gguf") || known_files.contains(&lower) {
                continue;
            }
            let size_mb = entry
                .metadata()
                .map(|m| (m.len() as f64 / (1024.0 * 1024.0)).round() as u32)
                .unwrap_or(0);
            list.push(ModelInfoPayload {
                id: format!("custom:{fname}"),
                name: fname.trim_end_matches(".gguf").to_string(),
                filename: fname.to_string(),
                size_mb,
                downloaded: true,
                path: p.to_string_lossy().to_string(),
                custom: true,
            });
        }
    }

    list
}

fn resolve_model_path(app: &AppHandle, model_id: &str) -> Result<(PathBuf, Option<&'static BuiltinModelSpec>), String> {
    let mdir = models_dir(app)?;
    if let Some(spec) = BUILTIN_MODELS.iter().find(|m| m.id == model_id) {
        return Ok((mdir.join(spec.filename), Some(spec)));
    }
    if let Some(fname) = model_id.strip_prefix("custom:") {
        let p = mdir.join(fname);
        if p.is_file() {
            return Ok((p, None));
        }
    }
    Err(format!("未找到模型标识: {model_id}"))
}

fn find_free_port() -> Result<u16, String> {
    let listener =
        TcpListener::bind("127.0.0.1:0").map_err(|e| format!("无法分配本地端口: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("无法读取端口: {e}"))?
        .port();
    drop(listener);
    Ok(port)
}

fn snapshot_status(app: &AppHandle, state: &LocalAiState) -> Result<LocalAiStatusPayload, String> {
    let mdir = models_dir(app)?;
    let exe = llama_server_exe(app)?;
    let engine_installed = exe.is_file();
    let models = build_model_list(&mdir);

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常".to_string())?;
    // Check if child exited unexpectedly
    if let Some(child) = guard.child.as_mut() {
        if let Ok(Some(_)) = child.try_wait() {
            guard.child = None;
            guard.port = None;
            guard.active_model_id = None;
            guard.backend = None;
        }
    }

    let has_gpu = Path::new(r"C:\Windows\System32\vulkan-1.dll").is_file();

    Ok(LocalAiStatusPayload {
        engine_installed,
        running: guard.child.is_some() && guard.port.is_some(),
        has_gpu,
        port: guard.port,
        active_model_id: guard.active_model_id.clone(),
        backend: guard.backend.clone(),
        models_dir: mdir.to_string_lossy().to_string(),
        models,
    })
}

fn spawn_llama_server(exe: &Path, model_path: &Path, port: u16, ngl: u32) -> Result<Child, String> {
    let mut cmd = Command::new(exe);
    cmd.args([
        "--model",
        &model_path.to_string_lossy(),
        "--host",
        "127.0.0.1",
        "--port",
        &port.to_string(),
        "--ctx-size",
        "2048",
        "--n-gpu-layers",
        &ngl.to_string(),
        "--no-webui",
    ])
    .stdin(Stdio::null())
    .stdout(Stdio::null())
    .stderr(Stdio::null());

    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.spawn()
        .map_err(|e| format!("启动 llama-server 失败: {e}"))
}

async fn wait_server_healthy(client: &reqwest::Client, port: u16, child: &mut Child) -> bool {
    let url = format!("http://127.0.0.1:{port}/health");
    for _ in 0..90 {
        if let Ok(Some(_)) = child.try_wait() {
            return false;
        }
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                return true;
            }
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }
    false
}

#[tauri::command]
pub fn qmx_local_ai_status(
    app: AppHandle,
    state: State<'_, LocalAiState>,
) -> Result<LocalAiStatusPayload, String> {
    snapshot_status(&app, &state)
}

#[tauri::command]
pub async fn qmx_local_ai_download(
    app: AppHandle,
    state: State<'_, LocalAiState>,
    model_id: String,
    hf_mirror: Option<String>,
) -> Result<LocalAiStatusPayload, String> {
    let client = build_download_client()?;

    // 1. Ensure llama-server.exe exists
    let exe = llama_server_exe(&app)?;
    if !exe.is_file() {
        let edir = engine_dir(&app)?;
        let zip_path = edir.join("llama-engine.zip");
        let vulkan_ok = Path::new(r"C:\Windows\System32\vulkan-1.dll").is_file();
        let engine_url = if vulkan_ok { LLAMA_VULKAN_URL } else { LLAMA_CPU_URL };
        let engine_label = if vulkan_ok {
            "推理引擎 (Vulkan GPU)"
        } else {
            "推理引擎 (CPU)"
        };

        emit_progress(&app, "engine", 1, 0.0, 29.0, &format!("准备下载{engine_label}…"));
        download_with_progress(&app, &client, engine_url, &zip_path, "engine", engine_label).await?;

        emit_progress(&app, "engine", 98, 29.0, 29.0, "正在解压 llama-server…");
        let zip_clone = zip_path.clone();
        let edir_clone = edir.clone();
        tauri::async_runtime::spawn_blocking(move || extract_llama_zip(&zip_clone, &edir_clone))
            .await
            .map_err(|e| format!("解压任务异常: {e}"))??;
        let _ = fs::remove_file(&zip_path);
    }

    // 2. Ensure GGUF model exists & has valid GGUF magic header
    let (model_path, spec_opt) = resolve_model_path(&app, &model_id)?;
    let already_ready = is_valid_gguf(&model_path);

    if !already_ready {
        let spec = spec_opt.ok_or_else(|| "自定义模型文件不存在或格式无效".to_string())?;
        let base = hf_mirror
            .as_deref()
            .unwrap_or("https://huggingface.co")
            .trim()
            .trim_end_matches('/');
        let url = format!("{base}/{}/resolve/main/{}", spec.hf_repo, spec.hf_rel_path);
        emit_progress(
            &app,
            "model",
            1,
            0.0,
            spec.approx_mb as f64,
            &format!("连接模型源下载 {}…", spec.filename),
        );
        download_with_progress(
            &app,
            &client,
            &url,
            &model_path,
            "model",
            &format!("模型 {}", spec.id.to_uppercase()),
        )
        .await?;
        if !is_valid_gguf(&model_path) {
            let _ = fs::remove_file(&model_path);
            return Err("下载的模型文件头校验失败（非有效 GGUF），请切换镜像源后重试".to_string());
        }
    }

    snapshot_status(&app, &state)
}

#[tauri::command]
pub async fn qmx_local_ai_start(
    app: AppHandle,
    state: State<'_, LocalAiState>,
    model_id: String,
) -> Result<LocalAiStatusPayload, String> {
    // If already running the requested model, return immediately
    {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常".to_string())?;
        if guard.active_model_id.as_deref() == Some(model_id.as_str()) {
            if let Some(child) = guard.child.as_mut() {
                if matches!(child.try_wait(), Ok(None)) && guard.port.is_some() {
                    drop(guard);
                    return snapshot_status(&app, &state);
                }
            }
        }
    }

    // Stop any previous server first
    state.shutdown();

    let exe = llama_server_exe(&app)?;
    if !exe.is_file() {
        return Err("尚未安装本地推理引擎，请先点击下载".to_string());
    }
    let (model_path, _) = resolve_model_path(&app, &model_id)?;
    if !model_path.is_file() {
        return Err("尚未下载该模型权重，请先点击下载".to_string());
    }

    let local_client = build_local_client()?;
    let vulkan_ok = Path::new(r"C:\Windows\System32\vulkan-1.dll").is_file();
    let attempts: Vec<(u32, &str)> = if vulkan_ok {
        vec![(99, "Vulkan GPU"), (0, "CPU")]
    } else {
        vec![(0, "CPU")]
    };

    for (ngl, label) in attempts {
        let port = find_free_port()?;
        emit_progress(
            &app,
            "starting",
            99,
            0.0,
            0.0,
            &format!("正在拉起本地推理引擎（{label}）…"),
        );
        let mut child = spawn_llama_server(&exe, &model_path, port, ngl)?;
        if wait_server_healthy(&local_client, port, &mut child).await {
            let gen_id = {
                let mut guard = state.inner.lock().map_err(|_| "状态锁异常".to_string())?;
                guard.child = Some(child);
                guard.port = Some(port);
                guard.active_model_id = Some(model_id);
                guard.backend = Some(label.to_string());
                guard.last_used = Instant::now();
                guard.watchdog_gen = guard.watchdog_gen.wrapping_add(1);
                guard.watchdog_gen
            };
            // Spawn lightweight idle VRAM watchdog (auto-stops llama-server after 10 min idle)
            let app_wd = app.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(Duration::from_secs(30)).await;
                    let st = app_wd.state::<LocalAiState>();
                    let should_unload = {
                        let Ok(guard) = st.inner.lock() else {
                            break;
                        };
                        if guard.watchdog_gen != gen_id || guard.child.is_none() {
                            break;
                        }
                        guard.last_used.elapsed() >= Duration::from_secs(IDLE_UNLOAD_SECS)
                    };
                    if should_unload {
                        st.shutdown();
                        if let Some(win) = app_wd.get_webview_window("main") {
                            let _ = win.eval("window.dispatchEvent(new CustomEvent('qmx:ai-idle-unload'));");
                        }
                        break;
                    }
                }
            });
            return snapshot_status(&app, &state);
        }
        let _ = child.kill();
        let _ = child.wait();
    }

    Err("本地 llama-server 启动超时或异常退出，请检查模型文件是否完整".to_string())
}

#[tauri::command]
pub fn qmx_local_ai_stop(
    app: AppHandle,
    state: State<'_, LocalAiState>,
) -> Result<LocalAiStatusPayload, String> {
    state.shutdown();
    snapshot_status(&app, &state)
}

#[tauri::command]
pub fn qmx_local_ai_cancel(state: State<'_, LocalAiState>) {
    state.cancel_inflight();
}

#[tauri::command]
pub async fn qmx_local_ai_complete(
    state: State<'_, LocalAiState>,
    prefix: String,
    suffix: String,
    max_tokens: Option<u32>,
    stop: Option<Vec<String>>,
) -> Result<CompleteResultPayload, String> {
    let (cancel_tx, cancel_rx) = tokio::sync::oneshot::channel::<()>();
    let port = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常".to_string())?;
        // Cancel any previous stale in-flight completion immediately
        if let Some(prev) = guard.active_cancel.take() {
            let _ = prev.send(());
        }
        let p = guard.port.ok_or_else(|| "本地 AI 引擎尚未启动".to_string())?;
        guard.active_cancel = Some(cancel_tx);
        guard.last_used = Instant::now();
        p
    };

    let t0 = Instant::now();
    let prompt = format!("<|fim_prefix|>{prefix}<|fim_suffix|>{suffix}<|fim_middle|>");
    let n_predict = max_tokens.unwrap_or(40).clamp(4, 128);

    let mut stops: Vec<String> = vec![
        "<|endoftext|>".to_string(),
        "<|file_sep|>".to_string(),
        "<|fim_prefix|>".to_string(),
        "<|fim_middle|>".to_string(),
    ];
    if let Some(extra) = stop {
        for s in extra {
            if !s.is_empty() && !stops.contains(&s) {
                stops.push(s);
            }
        }
    }

    #[derive(Serialize)]
    struct ReqBody<'a> {
        prompt: &'a str,
        n_predict: u32,
        temperature: f32,
        cache_prompt: bool,
        stop: &'a [String],
    }

    #[derive(Deserialize)]
    struct RespBody {
        content: Option<String>,
    }

    let client = build_local_client()?;
    let url = format!("http://127.0.0.1:{port}/completion");
    let req_fut = async {
        let resp = client
            .post(&url)
            .json(&ReqBody {
                prompt: &prompt,
                n_predict,
                temperature: 0.0,
                cache_prompt: true,
                stop: &stops,
            })
            .send()
            .await
            .map_err(|e| format!("本地推理请求失败: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("llama-server 返回 HTTP {}", resp.status()));
        }

        resp.json::<RespBody>()
            .await
            .map_err(|e| format!("解析本地推理响应失败: {e}"))
    };

    tokio::select! {
        biased;
        _ = cancel_rx => {
            Ok(CompleteResultPayload {
                text: String::new(),
                latency_ms: 0,
                cancelled: true,
            })
        }
        res = req_fut => {
            let body = res?;
            if let Ok(mut guard) = state.inner.lock() {
                guard.last_used = Instant::now();
            }
            Ok(CompleteResultPayload {
                text: body.content.unwrap_or_default(),
                latency_ms: t0.elapsed().as_millis() as u64,
                cancelled: false,
            })
        }
    }
}

#[tauri::command]
pub async fn qmx_local_ai_import_gguf(
    app: AppHandle,
    state: State<'_, LocalAiState>,
) -> Result<LocalAiStatusPayload, String> {
    let app_clone = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("导入本地 GGUF 模型文件")
            .add_filter("GGUF Model", &["gguf"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| format!("对话框异常: {e}"))?;

    if let Some(fp) = picked {
        let src = fp.into_path().map_err(|e| format!("无法读取路径: {e}"))?;
        let fname = src
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| "无效文件名".to_string())?
            .to_string();
        let dst = models_dir(&app)?.join(&fname);
        if src != dst {
            let src_c = src.clone();
            let dst_c = dst.clone();
            tauri::async_runtime::spawn_blocking(move || fs::copy(&src_c, &dst_c))
                .await
                .map_err(|e| format!("复制任务异常: {e}"))?
                .map_err(|e| format!("复制模型文件失败: {e}"))?;
        }
    }

    snapshot_status(&app, &state)
}

#[tauri::command]
pub fn qmx_local_ai_open_models_dir(app: AppHandle) -> Result<(), String> {
    let dir = models_dir(&app)?;
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("打开文件夹失败: {e}"))?;
    }
    Ok(())
}
