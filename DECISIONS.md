# Decisions

- **Separate from EvoOS.** EvoOS is an existing, smaller desktop with a different stack; BrowserOS starts fresh and leaves it untouched.
- **Name.** An unrelated open-source browser is also called BrowserOS. The requested name is kept; worth reconsidering before a large public launch.
- **Relative base path**, so one build works on GitHub Pages, any domain and localhost.
- **Metadata in memory, contents in IndexedDB**, so file listings are instant and large files are only read when opened.
- **Wallpapers are drawn in code**: no image downloads, no licensing questions, sharp at any resolution.
