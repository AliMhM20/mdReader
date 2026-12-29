// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  if app_lib::updater::apply::maybe_run_apply_helper() {
    return;
  }
  app_lib::run();
}
