// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/

#[cfg(target_os = "windows")]
mod print_pdf {
  use std::sync::mpsc;
  use std::time::Duration;

  use tauri::WebviewWindow;
  use webview2_com::{
    Microsoft::Web::WebView2::Win32::*, PrintToPdfCompletedHandler,
  };
  use windows::core::{Interface, PCWSTR};

  pub fn print_webview_to_pdf(window: WebviewWindow, path: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel::<Result<(), String>>();

    window
      .with_webview(move |platform| {
        let fail = |tx: &mpsc::Sender<Result<(), String>>, msg: String| {
          let _ = tx.send(Err(msg));
        };

        unsafe {
          let controller = platform.controller();
          let core = match controller.CoreWebView2() {
            Ok(v) => v,
            Err(e) => {
              fail(&tx, format!("WebView2 unavailable: {e}"));
              return;
            }
          };

          let webview7 = match core.cast::<ICoreWebView2_7>() {
            Ok(v) => v,
            Err(e) => {
              fail(&tx, format!("PrintToPdf unsupported: {e}"));
              return;
            }
          };

          let env6 = match platform.environment().cast::<ICoreWebView2Environment6>() {
            Ok(v) => v,
            Err(e) => {
              fail(&tx, format!("Print settings unavailable: {e}"));
              return;
            }
          };

          let settings = match env6.CreatePrintSettings() {
            Ok(v) => v,
            Err(e) => {
              fail(&tx, format!("Could not create print settings: {e}"));
              return;
            }
          };

          // Removes date / title / tauri.localhost / page counts.
          if let Err(e) = settings.SetShouldPrintHeaderAndFooter(false) {
            fail(&tx, format!("Could not disable headers/footers: {e}"));
            return;
          }
          // false avoids printing the dark app chrome as a black page frame.
          // Link/text colors still come through via print CSS.
          let _ = settings.SetShouldPrintBackgrounds(false);
          let _ = settings.SetShouldPrintSelectionOnly(false);

          let mut wide: Vec<u16> = path.encode_utf16().collect();
          wide.push(0);

          let tx_done = tx.clone();
          let handler = PrintToPdfCompletedHandler::create(Box::new(move |error_code, ok| {
            if let Err(e) = error_code {
              let _ = tx_done.send(Err(format!("PrintToPdf failed: {e}")));
              return Ok(());
            }
            if ok {
              let _ = tx_done.send(Ok(()));
            } else {
              let _ = tx_done.send(Err("PrintToPdf reported failure".into()));
            }
            Ok(())
          }));

          if let Err(e) = webview7.PrintToPdf(PCWSTR(wide.as_ptr()), &settings, &handler) {
            fail(&tx, format!("Could not start PrintToPdf: {e}"));
          }
        }
      })
      .map_err(|e| e.to_string())?;

    rx.recv_timeout(Duration::from_secs(120))
      .map_err(|_| "Timed out while writing PDF".to_string())?
  }
}

#[tauri::command]
async fn print_webview_to_pdf(
  window: tauri::WebviewWindow,
  path: String,
) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    tauri::async_runtime::spawn_blocking(move || print_pdf::print_webview_to_pdf(window, path))
      .await
      .map_err(|e| e.to_string())?
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = (window, path);
    Err("Silent preview PDF export is currently only supported on Windows".into())
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_store::Builder::new().build())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_opener::init())
    .invoke_handler(tauri::generate_handler![print_webview_to_pdf])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
