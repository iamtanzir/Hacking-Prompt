// SPDX-License-Identifier: AGPL-3.0-or-later

//! A window around the built reader and nothing else.
//!
//! The reader has no IPC commands, no plugins and no filesystem access, so the whole shell is
//! "open a window on `dist/`". That is deliberate: a bundled corpus needs no native surface,
//! and every command not exposed is a permission the app cannot be tricked into using.

/// Start the desktop app. Called from `main.rs` on desktop and from the mobile entry point.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running the Hacking Prompt window");
}
