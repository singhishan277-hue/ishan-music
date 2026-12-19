/** Where the app is running, for features that only exist on a desktop. */
export const IS_ANDROID = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)

export const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window

/** True in the Android app (Tauri Android WebView). */
export const IS_ANDROID_APP = IS_TAURI && IS_ANDROID

/** True in the desktop app (Windows, macOS, Linux): not Android, not the plain browser. */
export const IS_DESKTOP_APP = IS_TAURI && !IS_ANDROID
