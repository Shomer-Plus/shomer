# Shomer+ Code Signing Policy

> Required by [SignPath Foundation](https://signpath.org) for `$0` open-source Windows code signing and aligned with reproducible-build transparency for F-Droid / IzzyOnDroid.

## Signing Policy
1. **Free Open-Source Software:** All signed artifacts are built exclusively from public source code in `https://github.com/Shomer-Plus/shomer` under the MIT License.
2. **CI-Only Builds:** Release binaries (`ShomerSetup.exe`, `shomer-standard.apk`, `shomer-release.apk`) are compiled exclusively in automated GitHub Actions workflows — never on developer workstations.
3. **Zero Tracking / Zero Telemetry:** Signed builds contain zero ad SDKs, zero analytics trackers, and zero cloud URL inspection.
4. **Approvers & Roles:**
   - **Author / Maintainer:** `@Shomer-Plus` maintainers
   - **Reviewers / Approvers:** Repository maintainers reviewing pull requests and release tags before signing approval.
5. **Privacy Policy:** Shomer+ does not collect, sell, or transmit browsing history or personal DNS query logs to any third party.
