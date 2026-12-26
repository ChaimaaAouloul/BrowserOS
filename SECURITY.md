# Security

## Reporting

Please report privately through [GitHub's security advisories](https://github.com/ChaimaaAouloul/BrowserOS/security/advisories/new), not in a public issue. Only the latest version on `main` is maintained.

## What BrowserOS protects

- Files and app data stay in the browser. The content security policy blocks connections to other addresses.
- Imported files are treated as untrusted. HTML is sanitized, archives are read with size limits, backups and shared looks are validated.
- Shared desktop links carry appearance only, and ask before changing anything.

## What it does not protect

- **Data is not encrypted.** Anyone who can use your browser profile can read it. The same goes for a backup file.
- Other pages on the same address share the browser's storage. If you host BrowserOS yourself, give it an address of its own.
- Browser extensions with access to all sites can read the page.
