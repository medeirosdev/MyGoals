//! Persistência local: um único arquivo JSON na pasta de dados do app.
//! A escrita é atômica (arquivo temporário + rename) e mantém um backup da versão anterior.

use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const FILE_NAME: &str = "mygoals.json";

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("pasta de dados indisponível: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("não foi possível criar {}: {e}", dir.display()))?;
    Ok(dir.join(FILE_NAME))
}

/// Retorna o conteúdo salvo, ou uma string vazia se ainda não existe nada.
#[tauri::command]
pub fn load_data(app: AppHandle) -> Result<String, String> {
    let path = data_file(&app)?;
    if !path.exists() {
        return Ok(String::new());
    }
    fs::read_to_string(&path).map_err(|e| format!("erro ao ler {}: {e}", path.display()))
}

#[tauri::command]
pub fn save_data(app: AppHandle, json: String) -> Result<(), String> {
    // Nunca grava algo que não seja JSON válido por cima dos dados do usuário.
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("JSON inválido: {e}"))?;

    let path = data_file(&app)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json.as_bytes()).map_err(|e| format!("erro ao gravar: {e}"))?;
    if path.exists() {
        let _ = fs::copy(&path, path.with_extension("json.bak"));
    }
    fs::rename(&tmp, &path).map_err(|e| format!("erro ao finalizar gravação: {e}"))
}

#[tauri::command]
pub fn data_path(app: AppHandle) -> Result<String, String> {
    Ok(data_file(&app)?.display().to_string())
}
