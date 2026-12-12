mod ai;
mod storage;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            storage::load_data,
            storage::save_data,
            storage::data_path,
            ai::ai_detect,
            ai::ai_run,
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o MyGoals");
}
