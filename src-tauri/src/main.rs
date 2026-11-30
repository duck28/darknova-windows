#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(code) = openkraken_lib::git::rebase::maybe_handle_git_editor_cli(&args) {
        std::process::exit(code);
    }
    openkraken_lib::run();
}
