# ADR-0025: Built-in Shomer+ Clean Browser with Pre-Render DOM Sanitization

- **Status:** Accepted
- **Date:** 2026-12-16
- **Extends:** ADR-0022, ADR-0023, ADR-0024

## Context
Even with hardened DNS VPN, Chrome Managed Policies, and zero-delay Accessibility interception, third-party Chrome on non-rooted Android cannot have its DOM mutated directly without an external MITM proxy and User CA certificate. Users want **100% zero-flash, pre-render DOM element removal** directly on their phone with zero setup, zero certificates, and zero external servers.

## Decision
Ship a built-in Chromium `WebView`-powered **Shomer+ Clean Browser (`ShomerBrowserActivity`)** backed by a pure, JVM-tested `HtmlDomSanitizer`:
1. **`shouldInterceptRequest` Pre-Render HTML Rewriting:** Main-frame HTML responses are fetched and sanitized *before* Chromium parses a single DOM node — stripping `data:image/*;base64`, `<img>`, `<picture>`, `<video>`, video `<iframe>`, Google Search tabs (`tbm=isch`/`udm=2`/`tbm=vid`/`udm=7`/`tbm=shop`/`udm=28`/`tbm=nws`/`udm=50`), `#tads`/`#tadsb`/`.pla-unit` containers, and obfuscated `ממומן`/`Sponsored` cards, and injecting pre-render `<style>` + `MutationObserver` DOM removal script right after `<head>` (with CSP `nonce` forwarding).
2. **Pre-Fetch Subresource Blocking:** Ad networks, `/aclk`, `/pagead/`, blocked domains, `allowlistOnly` violations, and `image/*`/`video/*` URLs are rejected before 1 byte is fetched.
3. **Default Browser Support:** Register `ShomerBrowserActivity` with `ACTION_VIEW` + `CATEGORY_BROWSABLE` (`http`/`https`) so families can set Shomer+ Clean Browser as their default browser and optionally block Chrome via the `chrome_browser` toggle in the Dashboard.
