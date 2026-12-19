//! Opening web pages in the user's browser. The app's own window never navigates away: links
//! in the interface go through here instead.

/// The pages the Support window links to. Only these exact addresses open, so the command can't
/// be used to launch anything else.
const SUPPORT_LINKS: [&str; 5] = [
    "https://discord.gg/G9HAeT9eV",
    "https://github.com/singhishan277-hue",
    "https://github.com/singhishan277-hue",
    "https://github.com/singhishan277-hue/ishan-music/issues",
    "https://music.youtube.com",
];

/// Opens one of the Support window's links in the default browser.
#[tauri::command]
pub(crate) fn open_support_link(url: String) -> Result<(), String> {
    if !is_support_link(&url) {
        return Err("refusing to open an unexpected address".into());
    }
    open_in_browser(&url)
}

fn is_support_link(url: &str) -> bool {
    SUPPORT_LINKS.contains(&url)
}

/// Hands an address to the system's browser. Callers check the address first.
pub(crate) fn open_in_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let _ = url;
        return Err("Opening links is not available in the Android app yet.".into());
    }
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
    let mut command = std::process::Command::new("xdg-open");
    #[cfg(windows)]
    let mut command = {
        let mut c = std::process::Command::new("rundll32");
        c.arg("url.dll,FileProtocolHandler");
        c
    };
    #[cfg(not(target_os = "android"))]
    return command.arg(url).spawn().map(|_| ()).map_err(|e| e.to_string());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_support_links_open() {
        for url in SUPPORT_LINKS {
            assert!(is_support_link(url));
        }
        assert!(!is_support_link("https://discord.gg/G9HAeT9eV/../evil"));
        assert!(!is_support_link("https://example.com"));
        assert!(!is_support_link("file:///etc/passwd"));
        assert!(!is_support_link(""));
    }
}
