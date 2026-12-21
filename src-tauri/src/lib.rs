mod local_ai;
mod updater;

use base64::Engine as _;
use local_ai::LocalAiState;
use updater::UpdaterState;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, DragDropEvent, Manager, RunEvent, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, FilePath};

#[derive(Serialize)]
struct OpenFilePayload {
    path: String,
    name: String,
    content: String,
}

#[derive(Serialize)]
struct SavedFilePayload {
    path: String,
    name: String,
}

#[derive(Serialize)]
struct DirPickedPayload {
    path: String,
    name: String,
}

#[derive(Serialize)]
struct DirEntryPayload {
    name: String,
    path: String,
    kind: String,
}

#[derive(Serialize)]
struct BinaryFilePayload {
    mime: String,
    base64: String,
}

fn file_path_to_pathbuf(fp: FilePath) -> Result<PathBuf, String> {
    fp.into_path().map_err(|e| format!("无法解析本地路径: {e}"))
}

fn file_name_str(path: &Path) -> String {
    path.file_name()
        .and_then(|s| s.to_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

fn guess_mime(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .as_deref()
    {
        Some("md" | "markdown" | "mdx") => "text/markdown;charset=utf-8",
        Some("txt") => "text/plain;charset=utf-8",
        Some("webp") => "image/webp",
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        Some("avif") => "image/avif",
        Some("bmp") => "image/bmp",
        Some("json") => "application/json",
        _ => "application/octet-stream",
    }
}

#[tauri::command]
async fn qmx_pick_open_file(app: AppHandle) -> Result<Option<OpenFilePayload>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("打开 Markdown 文档")
            .add_filter("Markdown", &["md", "markdown", "mdx", "txt"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| format!("对话框任务异常: {e}"))?;

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(fp)?;
    let content = fs::read_to_string(&path).map_err(|e| format!("读取文件失败: {e}"))?;
    Ok(Some(OpenFilePayload {
        name: file_name_str(&path),
        path: path.to_string_lossy().to_string(),
        content,
    }))
}

#[tauri::command]
async fn qmx_pick_save_file(
    app: AppHandle,
    suggested_name: String,
    content: String,
) -> Result<Option<SavedFilePayload>, String> {
    let default_name = if suggested_name.ends_with(".md") || suggested_name.ends_with(".markdown") {
        suggested_name
    } else {
        format!("{suggested_name}.md")
    };

    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("保存 Markdown 文档")
            .set_file_name(&default_name)
            .add_filter("Markdown", &["md", "markdown"])
            .blocking_save_file()
    })
    .await
    .map_err(|e| format!("对话框任务异常: {e}"))?;

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(fp)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {e}"))?;
    }
    fs::write(&path, content.as_bytes()).map_err(|e| format!("写入文件失败: {e}"))?;
    Ok(Some(SavedFilePayload {
        name: file_name_str(&path),
        path: path.to_string_lossy().to_string(),
    }))
}

#[tauri::command]
async fn qmx_pick_directory(app: AppHandle) -> Result<Option<DirPickedPayload>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("选择本地笔记文件夹")
            .blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("对话框任务异常: {e}"))?;

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(fp)?;
    Ok(Some(DirPickedPayload {
        name: file_name_str(&path),
        path: path.to_string_lossy().to_string(),
    }))
}

#[tauri::command]
fn qmx_read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("读取失败: {e}"))
}

#[tauri::command]
fn qmx_write_text_file(path: String, content: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建父目录失败: {e}"))?;
    }
    fs::write(&p, content.as_bytes()).map_err(|e| format!("写入失败: {e}"))
}

#[tauri::command]
fn qmx_read_binary_b64(path: String) -> Result<BinaryFilePayload, String> {
    let p = PathBuf::from(&path);
    let bytes = fs::read(&p).map_err(|e| format!("读取二进制文件失败: {e}"))?;
    let base64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(BinaryFilePayload {
        mime: guess_mime(&p).to_string(),
        base64,
    })
}

#[tauri::command]
fn qmx_write_binary_b64(path: String, base64: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {e}"))?;
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64.as_bytes())
        .map_err(|e| format!("解码图片数据失败: {e}"))?;
    fs::write(&p, bytes).map_err(|e| format!("保存文件失败: {e}"))
}

#[tauri::command]
fn qmx_list_dir(path: String) -> Result<Vec<DirEntryPayload>, String> {
    let rd = fs::read_dir(&path).map_err(|e| format!("扫描目录失败: {e}"))?;
    let mut out = Vec::new();
    for entry in rd.flatten() {
        let ep = entry.path();
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        let kind = if meta.is_dir() {
            "directory"
        } else if meta.is_file() {
            "file"
        } else {
            continue;
        };
        out.push(DirEntryPayload {
            name: file_name_str(&ep),
            path: ep.to_string_lossy().to_string(),
            kind: kind.to_string(),
        });
    }
    Ok(out)
}

#[tauri::command]
fn qmx_ensure_dir(path: String) -> Result<(), String> {
    fs::create_dir_all(&path).map_err(|e| format!("创建目录失败: {e}"))
}

#[tauri::command]
fn qmx_path_exists(path: String, kind: Option<String>) -> bool {
    let p = Path::new(&path);
    match kind.as_deref() {
        Some("file") => p.is_file(),
        Some("directory") => p.is_dir(),
        _ => p.exists(),
    }
}

#[tauri::command]
fn qmx_get_startup_file() -> Option<String> {
    for arg in std::env::args().skip(1) {
        if arg.starts_with('-') {
            continue;
        }
        let p = PathBuf::from(&arg);
        if p.is_file() {
            return Some(p.to_string_lossy().to_string());
        }
    }
    None
}

#[tauri::command]
fn qmx_set_window_title(window: Window, title: String) -> Result<(), String> {
    window
        .set_title(&title)
        .map_err(|e| format!("设置标题失败: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(LocalAiState::default())
        .manage(UpdaterState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // Focus main window cleanly on launch
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_focus();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let str_paths: Vec<String> = paths
                    .iter()
                    .map(|p| p.to_string_lossy().to_string())
                    .collect();
                if let Ok(json) = serde_json::to_string(&str_paths) {
                    if let Some(webview) = window.get_webview_window(window.label()) {
                        let js = format!(
                            "window.dispatchEvent(new CustomEvent('qmx:native-drop', {{ detail: {{ paths: {json} }} }}));"
                        );
                        let _ = webview.eval(&js);
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            qmx_pick_open_file,
            qmx_pick_save_file,
            qmx_pick_directory,
            qmx_read_text_file,
            qmx_write_text_file,
            qmx_read_binary_b64,
            qmx_write_binary_b64,
            qmx_list_dir,
            qmx_ensure_dir,
            qmx_path_exists,
            qmx_get_startup_file,
            qmx_set_window_title,
            local_ai::qmx_local_ai_status,
            local_ai::qmx_local_ai_download,
            local_ai::qmx_local_ai_start,
            local_ai::qmx_local_ai_stop,
            local_ai::qmx_local_ai_complete,
            local_ai::qmx_local_ai_cancel,
            local_ai::qmx_local_ai_import_gguf,
            local_ai::qmx_local_ai_open_models_dir,
            updater::qmx_updater_check,
            updater::qmx_updater_install,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Qmarkdownx Desktop");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
            app_handle.state::<LocalAiState>().shutdown();
        }
    });
}
