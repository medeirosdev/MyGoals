//! Assistente de IA via CLIs instalados na máquina (Claude Code `claude` e Antigravity `agy`).
//!
//! Não usamos API nem chave: o app executa o CLI em modo não interativo (`-p`/`--print`),
//! pede saída JSON validada por um JSON Schema e devolve o objeto estruturado ao frontend.
//! O CLI roda numa pasta temporária vazia e (no caso do claude) sem ferramentas,
//! então ele só responde texto, nunca mexe em arquivos.

use serde::Serialize;
use serde_json::Value;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Serialize)]
pub struct ProviderInfo {
    id: String,
    label: String,
    available: bool,
    path: Option<String>,
}

fn binary_name(provider: &str) -> Option<&'static str> {
    match provider {
        "claude" => Some("claude"),
        "agy" => Some("agy"),
        _ => None,
    }
}

/// Pastas onde instaladores costumam colocar os CLIs. Um app aberto pelo menu do sistema
/// nem sempre herda o PATH do terminal, então procuramos nelas também.
fn extra_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from);
    if let Some(h) = &home {
        dirs.push(h.join(".local").join("bin"));
        dirs.push(h.join(".claude").join("local"));
        dirs.push(h.join(".npm-global").join("bin"));
        dirs.push(h.join(".bun").join("bin"));
        dirs.push(h.join(".volta").join("bin"));
    }
    if let Some(appdata) = std::env::var_os("APPDATA") {
        dirs.push(PathBuf::from(appdata).join("npm"));
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let local = PathBuf::from(local);
        dirs.push(local.join("Programs").join("claude"));
        dirs.push(local.join("Programs").join("agy"));
    }
    dirs.push(PathBuf::from("/usr/local/bin"));
    dirs.push(PathBuf::from("/opt/homebrew/bin"));
    dirs
}

fn resolve(provider: &str) -> Option<PathBuf> {
    let name = binary_name(provider)?;
    if let Ok(p) = which::which(name) {
        return Some(p);
    }
    let joined = std::env::join_paths(extra_dirs()).ok()?;
    let cwd = std::env::temp_dir();
    which::which_in(name, Some(joined), cwd).ok()
}

#[tauri::command]
pub fn ai_detect() -> Vec<ProviderInfo> {
    [("claude", "Claude CLI"), ("agy", "Antigravity (agy)")]
        .iter()
        .map(|(id, label)| {
            let path = resolve(id);
            ProviderInfo {
                id: id.to_string(),
                label: label.to_string(),
                available: path.is_some(),
                path: path.map(|p| p.display().to_string()),
            }
        })
        .collect()
}

#[tauri::command]
pub async fn ai_run(
    provider: String,
    prompt: String,
    schema: String,
    model: Option<String>,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || run_blocking(&provider, &prompt, &schema, model))
        .await
        .map_err(|e| format!("falha interna: {e}"))?
}

fn run_blocking(
    provider: &str,
    prompt: &str,
    schema: &str,
    model: Option<String>,
) -> Result<Value, String> {
    let bin = resolve(provider).ok_or_else(|| {
        format!("Não encontrei o CLI \"{provider}\". Instale e faça login nele, depois tente de novo.")
    })?;

    // Schema compacto em uma linha: evita problemas de escape de argumentos no Windows.
    let schema: Value = serde_json::from_str(schema).map_err(|e| format!("schema inválido: {e}"))?;
    let schema = schema.to_string();

    let workdir = std::env::temp_dir().join("mygoals-ai");
    let _ = std::fs::create_dir_all(&workdir);

    let mut cmd = Command::new(&bin);
    cmd.current_dir(&workdir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let model = model.filter(|m| !m.trim().is_empty());
    let stdin_prompt = match provider {
        "claude" => {
            cmd.args([
                "-p",
                "--output-format",
                "json",
                "--json-schema",
                &schema,
                "--tools",
                "",
                "--no-session-persistence",
                "--safe-mode",
            ]);
            if let Some(m) = &model {
                cmd.args(["--model", m]);
            }
            // O prompt vai pelo stdin: sem limite de tamanho de argumento nem problemas de escape.
            cmd.stdin(Stdio::piped());
            true
        }
        "agy" => {
            cmd.args(["--output-format", "json", "--json-schema", &schema]);
            if let Some(m) = &model {
                cmd.args(["--model", m]);
            }
            // O agy só aceita o prompt como argumento do --print.
            cmd.arg(format!("--print={prompt}"));
            cmd.stdin(Stdio::null());
            false
        }
        other => return Err(format!("provedor desconhecido: {other}")),
    };

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("não foi possível executar {}: {e}", bin.display()))?;

    if stdin_prompt {
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(prompt.as_bytes())
                .map_err(|e| format!("erro ao enviar o prompt: {e}"))?;
        }
    }

    // Lê stdout/stderr em threads para o processo nunca travar com o buffer cheio.
    let mut out = child.stdout.take().expect("stdout");
    let mut err = child.stderr.take().expect("stderr");
    let out_t = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = out.read_to_string(&mut s);
        s
    });
    let err_t = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = err.read_to_string(&mut s);
        s
    });

    let start = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) if start.elapsed() > TIMEOUT => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("A IA demorou demais para responder (5 min). Tente de novo.".into());
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(e) => return Err(format!("erro aguardando o CLI: {e}")),
        }
    };

    let stdout = out_t.join().unwrap_or_default();
    let stderr = err_t.join().unwrap_or_default();

    let parsed: Option<Value> = serde_json::from_str(stdout.trim()).ok();

    if let Some(v) = &parsed {
        let failed = v.get("is_error").and_then(Value::as_bool) == Some(true)
            || v.get("status").and_then(Value::as_str) == Some("ERROR");
        if failed {
            let msg = ["error", "result", "response"]
                .iter()
                .find_map(|k| v.get(*k).and_then(Value::as_str).filter(|s| !s.is_empty()))
                .unwrap_or("erro desconhecido");
            return Err(format!("O CLI retornou um erro: {msg}"));
        }
        if let Some(so) = v.get("structured_output").filter(|so| so.is_object()) {
            return Ok(so.clone());
        }
        // Sem saída estruturada: tenta achar o JSON dentro do texto da resposta.
        for key in ["result", "response"] {
            if let Some(text) = v.get(key).and_then(Value::as_str) {
                if let Some(obj) = extract_json_object(text) {
                    return Ok(obj);
                }
            }
        }
    }

    if !status.success() {
        let detail = if stderr.trim().is_empty() { stdout.trim() } else { stderr.trim() };
        return Err(format!(
            "O CLI terminou com erro ({status}). {}",
            truncate(detail, 600)
        ));
    }

    Err(format!(
        "Não consegui interpretar a resposta da IA. {}",
        truncate(stdout.trim(), 400)
    ))
}

/// Pega o último objeto JSON `{...}` válido dentro de um texto.
fn extract_json_object(text: &str) -> Option<Value> {
    if let Ok(v) = serde_json::from_str::<Value>(text.trim()) {
        if v.is_object() {
            return Some(v);
        }
    }
    let starts: Vec<usize> = text.match_indices('{').map(|(i, _)| i).collect();
    for start in starts.into_iter().rev() {
        let mut de = serde_json::Deserializer::from_str(&text[start..]).into_iter::<Value>();
        if let Some(Ok(v)) = de.next() {
            if v.is_object() && v.get("message").is_some() {
                return Some(v);
            }
        }
    }
    None
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let t: String = s.chars().take(max).collect();
        format!("{t}…")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCHEMA: &str = r#"{"type":"object","additionalProperties":false,"required":["message","questions"],"properties":{"message":{"type":"string"},"questions":{"type":"array","items":{"type":"string"}}}}"#;

    #[test]
    fn extracts_last_json_object() {
        let v = extract_json_object("texto antes {\"x\":1} e depois {\"message\":\"oi\",\"questions\":[]}").unwrap();
        assert_eq!(v["message"], "oi");
    }

    /// Chama os CLIs de verdade: `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn claude_cli_roundtrip() {
        let v = run_blocking("claude", "Diga oi em uma frase e faça 1 pergunta sobre metas de vida.", SCHEMA, None).unwrap();
        assert!(v["message"].as_str().unwrap().len() > 0, "{v}");
    }

    #[test]
    #[ignore]
    fn agy_cli_roundtrip() {
        let v = run_blocking("agy", "Diga oi em uma frase e faça 1 pergunta sobre metas de vida.\nSegunda linha do prompt.", SCHEMA, None).unwrap();
        assert!(v["message"].as_str().unwrap().len() > 0, "{v}");
    }
}
