pub mod docuement;
pub mod directory;

use crate::docuement::{Docuement, ChangePosition};
use crate::directory::{Directory};
use std::fs;
use std::path::PathBuf;

use serde::Serialize;
use tauri::async_runtime::spawn_blocking;
use std::path::Path;

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::sync::Mutex;

use clipboard_rs::{Clipboard, ClipboardContext};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_clipboard_manager::ClipboardExt;

use tauri::{WebviewUrl, WebviewWindowBuilder};
use tauri::{AppHandle, Emitter, State};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use tauri::Manager;
use dockspace_os::{
    desktop_cursor_position,
    window_at_desktop_point,
    NativeWindowKey,
};

use raw_window_handle::HasWindowHandle;
use chardetng::EncodingDetector;
use encoding_rs::Encoding;

pub struct ExplorerWatcher {
    watcher: Mutex<Option<RecommendedWatcher>>,
}

#[derive(Debug, Serialize, Clone)]
struct ExplorerFsEvent {
    kind: String,
    paths: Vec<String>,
}

#[derive(Debug, Serialize, Clone)]
enum DirKind {
    Unknown,
    File,
    Directory,
}

#[derive(Debug, Serialize, Clone)]
struct FileEntry {
    name: String,
    kind: DirKind,
}


pub struct FileScan {
    path: PathBuf,
    limit: Option<usize>,
    start_from: usize,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Package {
    pub text: String,
    pub end_position: u64,
    pub end: bool,
    pub encoding: String,
}

impl FileScan {
    pub fn new(path: PathBuf, limit: Option<usize>, start_from: usize) -> Self {
        Self {
            path,
            limit,
            start_from,
        }
    }

    fn scan(&self) -> Result<Vec<FileEntry>, String> {
        let entries = fs::read_dir(&self.path).map_err(|e| format!("Failed to read directory {:?}: {}", self.path, e))?;
        let mut result = Vec::new();

        for entry_result in entries.skip(self.start_from).take(self.limit.unwrap_or(usize::MAX)) {
            let entry = entry_result.map_err(|e| format!("Failed to read directory entry: {}", e))?;
            let name = entry.file_name().to_string_lossy().into_owned();
            let kind = match entry.file_type() {
                Ok(file_type) if file_type.is_dir() => DirKind::Directory,
                Ok(file_type) if file_type.is_file() => DirKind::File,
                _ => DirKind::Unknown,
            };

            result.push(FileEntry { name, kind });
        }

        Ok(result)
    }
}

#[tauri::command]
async fn scan_directory(path: String, limit: Option<usize>, start_from: usize) -> Result<Vec<FileEntry>, String> {
    spawn_blocking(move || {
        let scanner = FileScan::new(path.into(), limit, start_from);
        scanner.scan()
    }).await.map_err(|e| e.to_string())?
}


#[tauri::command(rename_all = "camelCase")]
async fn read_file(
    path: String,
    last_position: u64,
    load: usize,
) -> Result<Package, String> {
    let mut file = File::open(&path).map_err(|e| e.to_string())?;
    let file_size = file.metadata().map_err(|e| e.to_string())?.len();
    let mut prefix = vec![0u8; 64 * 1024];
    let prefix_len = file.read(&mut prefix).map_err(|e| e.to_string())?;
    prefix.truncate(prefix_len);

    let (encoding, bom_length) = if prefix.starts_with(&[0xEF, 0xBB, 0xBF]) {
        ("UTF-8", 3)
    } else if prefix.starts_with(&[0xFF, 0xFE, 0x00, 0x00]) {
        return Err("UTF-32 LE is not supported yet".into());
    } else if prefix.starts_with(&[0x00, 0x00, 0xFE, 0xFF]) {
        return Err("UTF-32 BE is not supported yet".into());
    } else if prefix.starts_with(&[0xFF, 0xFE]) {
        ("UTF-16LE", 2)
    } else if prefix.starts_with(&[0xFE, 0xFF]) {
        ("UTF-16BE", 2)
    } else {
        let mut detector = EncodingDetector::new();
        detector.feed(&prefix, true);

        let detected = detector.guess(None, true);
        (detected.name(), 0)
    };

    let start = if last_position == 0 {
        bom_length as u64
    } else {
        last_position
    };

    file.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;

    let mut buffer = vec![0u8; load];
    let bytes_read = file.read(&mut buffer).map_err(|e| e.to_string())?;
    buffer.truncate(bytes_read);

    let text = match encoding {
        "UTF-16LE" | "UTF-16BE" => {
            let usable_length = buffer.len() & !1;
            let units: Vec<u16> = buffer[..usable_length].chunks_exact(2).map(|chunk| {
                if encoding == "UTF-16LE" {
                    u16::from_le_bytes([chunk[0], chunk[1]])
                } else {
                    u16::from_be_bytes([chunk[0], chunk[1]])
                }
            }).collect();

            String::from_utf16_lossy(&units)
        }
        _ => {
            let detected = Encoding::for_label(encoding.as_bytes()).ok_or_else(|| format!("Unsupported encoding: {}", encoding))?;
            let (decoded, _, _) = detected.decode(&buffer);

            decoded.into_owned()
        }
    };

    let end_position = start + bytes_read as u64;

    Ok(Package {
        text,
        end_position,
        end: end_position >= file_size,
        encoding: encoding.to_string(),
    })
}

#[tauri::command]
async fn save_file(app: tauri::AppHandle, path: String, content: String, as_ext: bool) -> Result<(), String> {
    let save_path = if as_ext {
        let selected = app.dialog().file().set_file_name(&path).blocking_save_file();

        match selected {
            Some(path) => path.into_path().map_err(|e| e.to_string())?,
            None => return Ok(()),
        }
    } else {
        std::path::PathBuf::from(path)
    };

    fs::write(&save_path, content).map_err(|e| format!("Failed to save file '{}': {}", save_path.display(), e))
}

#[tauri::command]
async fn create_folder(parent_path: String, name: String) -> Result<(), String> {
    let name = name.trim();

    if name.is_empty() {
        return Err("Folder name cannot be empty".to_string());
    }

    let path = Path::new(&parent_path).join(name);

    if path.exists() {
        return Err(format!("'{}' already exists", name));
    }

    fs::create_dir(&path)
        .map_err(|e| format!("Failed to create folder '{}': {}", path.display(), e))
}

#[tauri::command]
async fn create_file(parent_path: String, name: String) -> Result<(), String> {
    let name = name.trim();

    if name.is_empty() {
        return Err("File name cannot be empty".to_string());
    }

    let path = Path::new(&parent_path).join(name);
    if path.exists() { return Err(format!("'{}' already exists", name)); }

    fs::File::create(&path).map(|_| ()).map_err(|e| format!("Failed to create file '{}': {}", path.display(), e))
}

#[tauri::command]
async fn move_folder(from: String, to: String) -> Result<(), String> {
    spawn_blocking(move || {
        let source = Path::new(&from);
        let destination_dir = Path::new(&to);

        if !source.is_dir() {
            return Err(format!("Source folder does not exist: '{}'", from));
        }

        if !destination_dir.is_dir() {
            return Err(format!("Destination folder does not exist: '{}'", to));
        }

        let source_path = fs::canonicalize(source).map_err(|e| e.to_string())?;
        let destination_path = fs::canonicalize(destination_dir).map_err(|e| e.to_string())?;

        if destination_path.starts_with(&source_path) {
            return Err("Cannot move a folder into itself or its descendants.".to_string());
        }

        let folder_name = source.file_name().ok_or_else(|| "Invalid source folder name".to_string())?;
        let target = destination_dir.join(folder_name);

        if target.exists() {
            return Err(format!("The destination already contains '{}'.", folder_name.to_string_lossy()));
        }

        fs::rename(source, &target).map_err(|e| { format!("Failed to move folder: {}", e) })
    })
    .await
    .map_err(|e| e.to_string())?
}

pub fn run() {
    tauri::Builder::default()
        .manage(DragTransferState { pending: Mutex::new(None)})
        .manage(DragState::default())
        .manage(ExplorerWatcher::default())
        .manage(Mutex::new(Docuement::new()))
        .manage(Mutex::new(Directory::new()))
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let active = app.state::<DragState>().active.clone();

            start_global_mouse_tracker(app.handle().clone(), active,);

            if cfg!(debug_assertions) {
                app.handle().plugin(tauri_plugin_log::Builder::default().level(log::LevelFilter::Info).build())?;
            }

            #[cfg(not(debug_assertions))]
            {
                use tauri::Manager;

                let window = app.get_webview_window("main").unwrap();
                window.open_devtools();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![ scan_directory, set_drag_tracking, read_file, save_file, create_folder, create_file, write_file_clipboard, move_folder, open_in_explorer, delete_element, rename_element, move_elements, get_type, copy_elements, open_file, open_folder, new_window, read_clipboard, get_recent, write_recent, remove_recent, start_explorer_watch, stop_explorer_watch, restore_element, open_overlay_devtools, set_pending_transfer, get_pending_transfer, clear_pending_transfer, confirm_tab_transfer, transfer_established, new_document, remove_document, new_context, remove_context, insert_text, remove_text, get_text, new_context, remove_context, has_context, swap_context, has_opened, insert_text, remove_text, get_text, get_buffer_text, set_text, char_count, line_count, get_line, get_line_content, get_char, get_range, get_position, get_line_ending, set_encoding, get_encoding, line_to_char, char_to_line, get_lines, reset_document, reset_directory, new_file, new_file_id, new_file_ids, update_changes ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

const FILE_CLIPBOARD_FORMAT: &str = "application/x-neuronide-file-list";

#[tauri::command]
fn open_overlay_devtools(app: tauri::AppHandle) {
    #[cfg(debug_assertions)]
    {
        use tauri::Manager;

        if let Some(window) = app.get_webview_window("drag-overlay") {
            window.open_devtools();
        } else {
            eprintln!("Drag overlay window not found");
        }
    }
}

#[tauri::command]
fn write_file_clipboard(payload: String) -> Result<(), String> {
    let clipboard = ClipboardContext::new().map_err(|e| e.to_string())?;

    clipboard.set_buffer(FILE_CLIPBOARD_FORMAT, payload.into_bytes()).map_err(|e| e.to_string())
}

#[tauri::command]
async fn read_clipboard(app: tauri::AppHandle) -> Result<String, String> {
    app.clipboard().read_text().map_err(|e| e.to_string())
}

#[tauri::command]
fn open_in_explorer(path: String) -> Result<(), String> {
    std::process::Command::new("explorer.exe").arg(path).spawn().map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
fn get_type(paths: Vec<String>) -> Vec<String> {
    paths.iter().map(|path| { match std::fs::metadata(path) {
        Ok(metadata) if metadata.is_file() => "File".to_string(),
        Ok(metadata) if metadata.is_dir() => "Directory".to_string(),
        _ => "Unknown".to_string(),
    }}).collect()
}

#[tauri::command]
fn move_elements(paths: Vec<String>, to: String) -> Result<(), String> {
    for path in paths {
        let source = Path::new(&path);
        let file_name = source.file_name().ok_or_else(|| format!("Invalid source path: {}", path))?;
        let destination = Path::new(&to).join(file_name);

        std::fs::rename(source, &destination).map_err(|e| format!("Failed to move {}: {}", path, e))?;
    }

    Ok(())
}

#[tauri::command]
fn copy_elements(paths: Vec<String>, to: String) -> Result<(), String> {
    for path in paths {
        let source = Path::new(&path);
        let file_name = source.file_name().ok_or_else(|| format!("Invalid source path: {}", path))?;
        let destination = Path::new(&to).join(file_name);

        if source.is_file() {
            fs::copy(source, &destination).map_err(|e| format!("Failed to copy {}: {}", path, e))?;
        } else if source.is_dir() {
            copy_directory(source, &destination).map_err(|e| format!("Failed to copy directory {}: {}", path, e))?;
        } else {
            return Err(format!("Unknown file type: {}", path));
        }
    }

    Ok(())
}

fn copy_directory(source: &Path, destination: &Path) -> std::io::Result<()> {
    fs::create_dir_all(destination)?;

    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let source_path = entry.path();
        let destination_path = destination.join(entry.file_name());

        if source_path.is_dir() {
            copy_directory(&source_path, &destination_path)?;
        } else {
            fs::copy(&source_path, &destination_path)?;
        }
    }

    Ok(())
}
#[tauri::command]
async fn delete_element(path: String) -> Result<(), String> {
    spawn_blocking(move || {
        trash::delete(path).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn restore_element(path: String) -> Result<(), String> {
    spawn_blocking(move || {
        #[cfg(not(target_os = "macos"))]
        {
            use trash::os_limited::{list, restore_all};

            let items = list().map_err(|e| e.to_string())?;
            let target = std::path::Path::new(&path);

            let matching_items: Vec<_> = items.into_iter().filter(|item| item.original_path() == target).collect();

            if matching_items.is_empty() {
                return Err(format!("Item not found in Trash: {}", path));
            }

            restore_all(matching_items).map_err(|e| e.to_string())
        }

        // MacOS is disabled.
        #[cfg(target_os = "macos")] { let _ = path; Ok(()) }
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn rename_element(path: String, new_name: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let old_path = std::path::PathBuf::from(path);
        let parent = old_path.parent().ok_or("Invalid path")?;
        let new_path = parent.join(&new_name);

        if new_path.exists() {
            return Err("An entry with that name already exists".to_string());
        }

        std::fs::rename(old_path, new_path).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_file(app: tauri::AppHandle, path: String) -> Option<String> {
    let file = app.dialog().file().set_directory(path).blocking_pick_file();
    file.map(|path| path.to_string())
}

#[tauri::command]
async fn open_folder(app: tauri::AppHandle, path: String) -> Option<String> {
    let folder = app.dialog().file().set_directory(path).blocking_pick_folder();
    folder.map(|path| path.to_string())
}

#[tauri::command]
async fn new_file(app: tauri::AppHandle, path: String) -> Option<String> {
    let file = app.dialog().file().set_directory(path).blocking_save_file();
    file.map(|path| path.to_string())
}

#[tauri::command]
async fn new_window(app: tauri::AppHandle, path: Option<String>) -> Result<(), String> {
    let label = format!("window-{}", uuid::Uuid::new_v4());

    let url = match path {
        Some(path) => format!("index.html?path={}", urlencoding::encode(&path)),
        None => "index.html".to_string(),
    };

    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(url.into()))
        .title("New Window")
        .inner_size(1000.0, 700.0)
        .decorations(false)
        .build()
        .map_err(|e| e.to_string())?;

    Ok(())
}


#[tauri::command]
fn get_recent() -> Result<String, String> {
    let app_data = std::env::var("LOCALAPPDATA").map_err(|e| e.to_string())?;
    let data_dir = PathBuf::from(app_data).join("NeuronIDE").join("data");
    let recent_file = data_dir.join("recent.json");

    fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;

    if !recent_file.exists() {
        fs::write(&recent_file, "{}").map_err(|e| e.to_string())?;
    }

    fs::read_to_string(&recent_file).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_recent(path: String, date: String) -> Result<(), String> {
    let app_data = std::env::var("LOCALAPPDATA").map_err(|e| e.to_string())?;
    let data_dir = PathBuf::from(app_data).join("NeuronIDE").join("data");
    let recent_file = data_dir.join("recent.json");

    fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;

    let recent: serde_json::Map<String, serde_json::Value> =
        if recent_file.exists() {
            let content = fs::read_to_string(&recent_file).map_err(|e| e.to_string())?;
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            serde_json::Map::new()
        };

    let mut updated = serde_json::Map::new();
    updated.insert(path, serde_json::json!({ "Date": date }),);

    for (key, value) in recent.into_iter() {
        if !updated.contains_key(&key) { updated.insert(key, value); }
    }

    let json = serde_json::to_string_pretty(&updated).map_err(|e| e.to_string())?;
    fs::write(&recent_file, json).map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
fn remove_recent(path: String) -> Result<(), String> {
    let app_data = std::env::var("LOCALAPPDATA").map_err(|e| e.to_string())?;
    let data_dir = PathBuf::from(app_data).join("NeuronIDE").join("data");
    let recent_file = data_dir.join("recent.json");

    if !recent_file.exists() {
        return Ok(());
    }

    let content = fs::read_to_string(&recent_file).map_err(|e| e.to_string())?;

    let mut recent: serde_json::Map<String, serde_json::Value> =
        serde_json::from_str(&content).unwrap_or_default();

    recent.remove(&path);

    let json = serde_json::to_string_pretty(&recent).map_err(|e| e.to_string())?;
    fs::write(&recent_file, json).map_err(|e| e.to_string())?;

    Ok(())
}


impl Default for ExplorerWatcher {
    fn default() -> Self {
        Self {
            watcher: Mutex::new(None),
        }
    }
}

#[tauri::command]
fn start_explorer_watch(app: AppHandle,state: State<'_, ExplorerWatcher>, path: String) -> Result<(), String> {
    let mut watcher_state = state.watcher.lock().map_err(|e| e.to_string())?;
    let app_handle = app.clone();

    let mut watcher = notify::recommended_watcher(move |result: notify::Result<notify::Event>| {
        match result {
            Ok(event) => {
                let kind = match event.kind {
                    notify::EventKind::Create(_) => "created",
                    notify::EventKind::Remove(_) => "deleted",
                    notify::EventKind::Modify(notify::event::ModifyKind::Name(notify::event::RenameMode::From)) => "rename_from",
                    notify::EventKind::Modify(notify::event::ModifyKind::Name(notify::event::RenameMode::To)) => "rename_to",
                    notify::EventKind::Modify(notify::event::ModifyKind::Name(notify::event::RenameMode::Both)) => "renamed",
                    notify::EventKind::Modify(notify::event::ModifyKind::Name(_)) => "rename_unknown",
                    notify::EventKind::Modify(_) => "modified",
                    _ => "other",
                };

                let paths: Vec<String> = event.paths.iter().map(|p| p.to_string_lossy().to_string()).collect();
                let payload = ExplorerFsEvent { kind: kind.to_string(), paths, };

                if let Err(error) = app_handle.emit("explorer-watchdog", payload) { eprintln!("[watcher] Emit error: {}", error); }
            }
            Err(error) => { eprintln!("[watcher] Notify error: {}", error); }
        }}).map_err(|e| e.to_string())?;

    watcher.watch(Path::new(&path), RecursiveMode::Recursive).map_err(|e| e.to_string())?;
    *watcher_state = Some(watcher);

    Ok(())
}

#[tauri::command]
fn stop_explorer_watch(state: State<'_, ExplorerWatcher>) -> Result<(), String> {
    let mut watcher_state = state.watcher.lock().map_err(|e| e.to_string())?;
    *watcher_state = None;

    Ok(())
}



use rdev::{listen, EventType};
use std::{ sync::{ atomic::{AtomicBool, Ordering}, Arc, }, thread };

#[derive(Default)]
struct DragState {
    active: Arc<AtomicBool>,
}

#[derive(Clone, Serialize)]
struct MousePosition {
    x: f64,
    y: f64,
}

use serde::{Deserialize};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingTransfer {
    pub id: i32,
    pub window_id: i32,
    pub path: String,
    pub name: String,
    pub source_window: String,
    pub target_window: Option<String>,
    pub selected: bool,
    pub root: String,
}

pub struct DragTransferState {
    pub pending: Mutex<Option<PendingTransfer>>,
}

fn get_window_under_cursor(app: &tauri::AppHandle) -> Option<String> {
    let point = desktop_cursor_position()?;

    let overlay_key = match app.get_webview_window("drag-overlay") {
        Some(overlay) => match overlay.window_handle() {
            Ok(handle) => NativeWindowKey::from_handle(handle),
            Err(_) => None,
        },
        None => None,
    };

    let exclude: Vec<NativeWindowKey> = overlay_key.into_iter().collect();
    let target = window_at_desktop_point(point, &exclude)?;

    for (label, window) in app.webview_windows() {
        if label == "drag-overlay" {
            continue;
        }

        let native_key = match window.window_handle() {
            Ok(handle) => NativeWindowKey::from_handle(handle),
            Err(_) => continue,
        };

        if native_key == Some(target) {
            return Some(label);
        }
    }

    None
}

fn handle_drag_drop(app: &tauri::AppHandle) {
    if let Some(destination) = get_window_under_cursor(app) {
        if let Some(state) = app.try_state::<DragTransferState>() {
            if let Ok(mut pending) = state.pending.lock() {
                if let Some(transfer) = pending.as_mut() { transfer.target_window = Some(destination.clone()); }
            }
        }

        let _ = app.emit_to(&destination, "drag:drop", ());
    } else {
        let _ = app.emit_to("drag-overlay", "drag:drop", serde_json::json!({
            "outside": true
        }));
    }

    let _ = app.emit_to("drag-overlay", "drag:end", ());
}

fn start_global_mouse_tracker(app: tauri::AppHandle, active: Arc<AtomicBool>,) {
    thread::spawn(move || {
        let _ = listen(move |event| {
            match event.event_type {
                EventType::MouseMove { x, y } => {
                    if !active.load(Ordering::Relaxed) { return; }
                    let _ = app.emit("drag:move", MousePosition { x, y });
                }

                EventType::ButtonRelease(rdev::Button::Left) => {
                    if !active.swap(false, Ordering::Relaxed) {
                        return;
                    }

                    let app_handle = app.clone();

                    let _ = app.run_on_main_thread(move || {
                        handle_drag_drop(&app_handle);
                    });
                }

                _ => {}
            }
        });
    });
}

#[tauri::command]
fn set_drag_tracking(active: bool, state: tauri::State<'_, DragState>) {
    state.active.store(active, Ordering::Relaxed);
}

#[tauri::command]
fn set_pending_transfer(state: tauri::State<'_, DragTransferState>, transfer: PendingTransfer) -> Result<(), String> {
    *state.pending.lock().map_err(|e| e.to_string())? = Some(transfer);
    Ok(())
}

#[tauri::command]
fn get_pending_transfer(state: tauri::State<'_, DragTransferState>) -> Result<Option<PendingTransfer>, String> {
    Ok(state.pending.lock().map_err(|e| e.to_string())?.clone())
}

#[tauri::command]
fn clear_pending_transfer(state: tauri::State<'_, DragTransferState>) -> Result<(), String> {
    *state.pending.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

#[tauri::command]
fn confirm_tab_transfer(source_window: String, path: String, state: tauri::State<'_, DragTransferState>,) -> Result<(), String> {
    let mut pending = state.pending.lock().map_err(|e| e.to_string())?;

    if let Some(transfer) = pending.as_ref() {
        if transfer.source_window == source_window && transfer.path == path { *pending = None; return Ok(()); }
    }

    Err("Pending transfer does not match".into())
}

#[tauri::command]
fn transfer_established(app: tauri::AppHandle, state: tauri::State<'_, DragTransferState>) -> Result<PendingTransfer, String> {
    let mut pending = state.pending.lock().map_err(|e| e.to_string())?;
    let transfer = pending.as_ref().ok_or("No pending transfer")?.clone();
    app.emit_to(&transfer.source_window, "drag:transfer_established", transfer.clone()).map_err(|e| { e.to_string() })?;

    *pending = None;
    Ok(transfer)
}

type DocumentState = Mutex<Docuement>;

#[tauri::command]
fn new_document(state: State<'_, DocumentState>) -> Result<i32, String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    Ok(doc.new_document())
}

#[tauri::command]
fn remove_document(document_id: i32, state: State<'_, DocumentState>,) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.remove_document(document_id);
    Ok(())
}

#[tauri::command]
fn new_context(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.new_context(document_id, context_id)
}

#[tauri::command]
fn remove_context(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.remove_context(document_id, context_id)
}

#[tauri::command]
fn has_context(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<bool, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    Ok(doc.has_context(document_id, context_id))
}

#[tauri::command]
fn swap_context(state: State<'_, Mutex<Docuement>>, from: i32, to: i32, id: i32) -> Result<(), String> {
    state.lock().map_err(|e| e.to_string())?.swap_context(from, to, id)
}

#[tauri::command]
fn has_opened(state: State<'_, Mutex<Docuement>>, context_id: i32,) -> Result<bool, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    Ok(doc.has_opened(context_id))
}

#[tauri::command]
fn update_changes(document_id: i32, context_id: i32, changes: Vec<ChangePosition>, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.update_changes(document_id, context_id, changes)
}

#[tauri::command]
fn insert_text(document_id: i32, context_id: i32, text: String, offset: usize, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.insert_text(document_id, context_id, text, offset)
}

#[tauri::command]
fn remove_text(document_id: i32, context_id: i32, offset: usize, length: usize, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.remove_text(document_id, context_id, offset, length)
}

#[tauri::command]
fn get_text(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<String, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_text(document_id, context_id)
}

#[tauri::command]
fn get_buffer_text(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<String, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_buffer_text(document_id, context_id)
}

#[tauri::command]
fn set_text(document_id: i32, context_id: i32, text: String, state: State<'_, DocumentState>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.set_text(document_id, context_id, text)
}

#[tauri::command]
fn char_count(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<usize, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.char_count(document_id, context_id)
}

#[tauri::command]
fn line_count(document_id: i32, context_id: i32, state: State<'_, DocumentState>) -> Result<usize, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.line_count(document_id, context_id)
}

#[tauri::command]
fn get_line(document_id: i32, context_id: i32, line: usize, state: State<'_, DocumentState>) -> Result<Option<String>, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_line(document_id, context_id, line)
}

#[tauri::command]
fn get_lines(document_id: i32, context_id: i32, start: usize, end: usize, state: State<'_, DocumentState>) -> Result<Vec<String>, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_lines(document_id, context_id, start, end)
}

#[tauri::command]
fn get_line_content(document_id: i32, context_id: i32, line_index: usize, state: State<'_, DocumentState>) -> Result<Option<String>, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_line_content(document_id, context_id, line_index)
}

#[tauri::command]
fn get_char(document_id: i32, context_id: i32, char_index: usize, state: State<'_, DocumentState>) -> Result<Option<String>, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_char(document_id, context_id, char_index)
}

#[tauri::command]
fn get_range(document_id: i32, context_id: i32, start: usize, end: usize, state: State<'_, DocumentState>) -> Result<String, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_range(document_id, context_id, start, end)
}

#[tauri::command]
fn get_position(document_id: i32, context_id: i32, char_index: usize, state: State<'_, DocumentState>) -> Result<Vec<usize>, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_position(document_id, context_id, char_index)
}

#[tauri::command]
fn get_line_ending(state: State<'_, Mutex<Docuement>>, document_id: i32,context_id: i32,) -> Result<String, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.get_line_ending(document_id, context_id)
}

#[tauri::command]
fn set_encoding(state: State<'_, Mutex<Docuement>>, context_id: i32, encoding: String) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.set_encoding(context_id, encoding);
    Ok(())
}

#[tauri::command]
fn get_encoding(state: State<'_, Mutex<Docuement>>, document_id: i32, context_id: i32) -> Result<String, String> {
    let doc: std::sync::MutexGuard<'_, Docuement> = state.lock().map_err(|e| e.to_string())?;
    doc.get_encoding(document_id, context_id)
}

#[tauri::command]
fn line_to_char(document_id: i32, context_id: i32, line_index: usize, state: State<'_, DocumentState>) -> Result<usize, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.line_to_char(document_id, context_id, line_index)
}

#[tauri::command]
fn char_to_line(document_id: i32, context_id: i32, char_index: usize, state: State<'_, DocumentState>) -> Result<usize, String> {
    let doc = state.lock().map_err(|e| e.to_string())?;
    doc.char_to_line(document_id, context_id, char_index)
}

#[tauri::command]
fn reset_document(document_id: i32, state: State<'_, Mutex<Docuement>>) -> Result<(), String> {
    let mut doc = state.lock().map_err(|e| e.to_string())?;
    doc.reset_document(document_id)
}

#[tauri::command]
fn new_file_id(state: State<'_, Mutex<Directory>>, parent_id: Option<i32>, parent_path: Option<String>, name: String, window: String) -> Result<i32, String> {
    let mut directory = state.lock().map_err(|e| e.to_string())?;

    Ok(directory.new_file(parent_id, parent_path, name, window))
}

#[tauri::command]
fn new_file_ids(state: State<'_, Mutex<Directory>>, parent_id: Option<i32>, parent_path: Option<String>, names: Vec<String>, count: i32, window: String) -> Result<Vec<i32>, String> {
    let mut directory = state.lock().map_err(|e| e.to_string())?;

    Ok(directory.new_files(parent_id, parent_path, names, count, window))
}

#[tauri::command]
fn reset_directory(state: State<'_, Mutex<Directory>>, window: String) -> Result<(), String> {
    let mut directory = state.lock().map_err(|e| e.to_string())?;

    directory.reset_directory(window);

    Ok(())
}