try {
  if (window.localStorage.getItem("svara_theme") === "dark") {
    document.documentElement.classList.add("dark");
  }
} catch {
  // Default remains light mode when storage is unavailable.
}
