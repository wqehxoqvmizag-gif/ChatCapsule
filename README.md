# ChatCapsule

**Local Discord conversation exporter for Vencord.**

Preserve a selected excerpt of a conversation as a readable, self-contained HTML or plain-text file. Right-click a message, choose **ChatCapsule: export around message**, then review and download only the messages you want to keep.

## Features

- One menu item, with 30 or 40 already-loaded messages on either side of the selected message (at most 81 in total).
- Individual and range selection, local TXT or styled HTML export.
- No automatic collection, history requests, external services, telemetry, token handling, or uploads by the plugin.
- Filters blocked or deleted messages, hides spoilers, and lists attachment filenames without downloading their contents. HTML escapes message text and has no external resources.
- Exports are excerpts rather than complete or authenticated transcripts. The selected channel's loaded-message cache determines which messages are available.

## Install

ChatCapsule is an **unofficial** Vencord user plugin, not part of the standard Vencord distribution. A custom build of Vencord is required. Follow the [official Vencord custom-plugin guide](https://docs.vencord.dev/installing/custom-plugins/) and install the prerequisites from the [build guide](https://docs.vencord.dev/installing/).

The current version was built against Vencord commit `39263b01c71bc93d0c31dab5df4d28dfc99f29aa`. From a working folder on Windows:

```powershell
git clone https://github.com/wqehxoqvmizag-gif/ChatCapsule.git
git clone https://github.com/Vendicated/Vencord.git
Set-Location Vencord
git checkout 39263b01c71bc93d0c31dab5df4d28dfc99f29aa
New-Item -ItemType Directory -Force src/userplugins | Out-Null
Copy-Item -Recurse ../ChatCapsule/src/userplugins/chatCapsule src/userplugins/
pnpm install --frozen-lockfile
pnpm build
pnpm inject
```

Restart Discord and enable ChatCapsule in Vencord's Plugins settings. Right-click a loaded message in a conversation to open the export preview. If fewer messages are available, navigate near your target message and reopen the preview. Save the output locally.

**Privacy and compatibility:** Only export conversations you are entitled to keep; respect others' privacy before sharing. Vencord is a client modification, and Discord may restrict use of modified clients. Vencord's team does not support custom plugins. Internal Discord cache and UI changes can break functionality. This plugin does not grant access to messages or channels you cannot already access.

## Tests

Copy the two `chatcapsule-*-test.mjs` files to the Vencord checkout root after installing its dependencies. Run:

```sh
node chatcapsule-range-test.mjs
node chatcapsule-ui-test.mjs
pnpm build
```

These are synthetic range and UI tests, not live Discord certification.

## Credits

- **mercurial** — concept, feedback and project contributor.
- **Mia** — AI-assisted implementation.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE). Vencord is maintained independently by its contributors; this repository is not affiliated with Discord or Vencord.