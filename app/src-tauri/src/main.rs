// SPDX-License-Identifier: AGPL-3.0-or-later

// Keep a console window out of a release build on Windows; a debug build keeps it so a panic
// still prints somewhere.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    hacking_prompt_lib::run()
}
