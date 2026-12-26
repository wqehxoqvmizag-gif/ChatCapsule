/*
 * ChatCapsule — user-triggered, local-only message excerpts.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import type { NavContextMenuPatchCallback } from "@api/ContextMenu";
import type { Message } from "@vencord/discord-types";
import definePlugin from "@utils/types";
import { ChannelStore, GuildMemberStore, Menu, MessageStore, showToast } from "@webpack/common";

import { filename, makeHtml, makeText, type SavedMessage } from "./export";
import { around, cachedArray } from "./range";

let dialog: HTMLDialogElement | undefined;
let pending: ReturnType<typeof setTimeout> | undefined;

function rowFor(message: Message) {
    return document.getElementById(`chat-messages-${message.channel_id}-${message.id}`);
}

function eligible(m: Message | undefined, channel: string): m is Message {
    return Boolean(m?.author && m.channel_id === channel && typeof m.id === "string" && /^\d+$/.test(m.id) &&
        !m.blocked && !(m as Message & { deleted?: boolean; }).deleted);
}

// Read the already-loaded current chat only, on a user's explicit action.
// Never fetch history, invoke Discord REST, auto-scroll or inspect other channels.
function neighborhood(anchor: Message): Message[] {
    const channel = anchor.channel_id;
    const records = new Map<string, Message>();
    try {
        for (const m of cachedArray<Message>(MessageStore.getMessages(channel))) {
            if (eligible(m, channel)) records.set(m.id, m);
        }
    } catch {
        // Discord's internal cache shape can change. Fall back to the mounted list.
    }
    const list = rowFor(anchor)?.closest('[data-list-id="chat-messages"], ol, ul');
    const prefix = `chat-messages-${channel}-`;
    if (list) {
        for (const row of list.querySelectorAll<HTMLElement>('[id^="chat-messages-"]')) {
            if (!row.id.startsWith(prefix)) continue;
            const id = row.id.slice(prefix.length);
            if (!/^\d+$/.test(id) || records.has(id)) continue;
            try {
                const m = MessageStore.getMessage(channel, id);
                if (eligible(m, channel)) records.set(m.id, m);
            } catch { /* Do not let a single unavailable row break the dialog. */ }
        }
    }
    if (eligible(anchor, channel)) records.set(anchor.id, anchor);
    // Bound the *snapshot and UI* to 81 messages, even if a large cache exists.
    return around(records.values(), anchor.id, 40);
}

function safeTimestamp(m: Message): string {
    try {
        const d = new Date(m.timestamp);
        if (!Number.isNaN(d.valueOf())) return d.toISOString();
    } catch { /* Older clients may use a different timestamp type. */ }
    try {
        return new Date(Number((BigInt(m.id) >> 22n) + 1420070400000n)).toISOString();
    } catch { return "Unknown time"; }
}

function snapshot(m: Message): SavedMessage {
    let member: ReturnType<typeof GuildMemberStore.getMember> = null;
    try {
        const channel = ChannelStore.getChannel(m.channel_id);
        if (channel?.guild_id) member = GuildMemberStore.getMember(channel.guild_id, m.author.id);
    } catch { /* Username is sufficient if the server nick is unavailable. */ }
    // Raw text is available for loaded but off-screen messages. Keep spoilers hidden.
    const body = (typeof m.content === "string" ? m.content : "")
        .replace(/\|\|[\s\S]*?(?:\|\||$)/g, "[spoiler hidden]")
        .replace(/<a?:([\w-]+):\d+>/g, ":$1:");
    return {
        id: m.id,
        author: member?.nick || m.author.globalName || m.author.username || "Unknown",
        username: m.author.username || "",
        color: member?.colorString || m.colorString || "#c5bfff",
        timestamp: safeTimestamp(m),
        edited: Boolean(m.editedTimestamp),
        bot: Boolean(m.author.bot),
        body,
        reply: "",
        attachments: Array.isArray(m.attachments) ? m.attachments.filter(a => a && typeof a.filename === "string")
            .map(a => a.spoiler || a.filename.startsWith("SPOILER_") ? "[spoiler attachment]" : a.filename) : []
    };
}

function reportFailure() {
    // Don't print chat content, even on a failure.
    console.warn("[ChatCapsule] Could not complete the requested action.");
    try { showToast({ text: "ChatCapsule: action failed. Try another message.", variant: "critical" }); }
    catch { /* Even if Discord's toast API changes, do not propagate an exception. */ }
}

function guard(action: () => void) {
    try { action(); } catch { reportFailure(); }
}

function closeDialog() {
    const d = dialog;
    dialog = undefined;
    if (!d) return;
    try { if (d.open) d.close(); } catch { /* Remove anyway. */ }
    d.remove();
}

function download(title: string, format: "txt" | "html", items: SavedMessage[]) {
    const content = format === "txt" ? "\uFEFF" + makeText(title, items) : makeHtml(title, items);
    const url = URL.createObjectURL(new Blob([content], { type: format === "txt" ? "text/plain;charset=utf-8" : "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename(title, format);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function button(label: string, action: () => void, primary = false) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = "border:0;border-radius:7px;padding:9px 13px;color:white;font:inherit;cursor:pointer;background:" + (primary ? "#5865f2" : "#3a3b43");
    b.addEventListener("click", () => guard(action));
    return b;
}

function openReview(anchor: Message) {
    closeDialog();
    if (!rowFor(anchor)) { reportFailure(); return; }
    const records: SavedMessage[] = [];
    for (const m of neighborhood(anchor)) {
        try { records.push(snapshot(m)); } catch { /* A malformed item cannot break the rest. */ }
    }
    const center = records.findIndex(m => m.id === anchor.id);
    if (center < 0) { reportFailure(); return; }
    let title = "Conversation";
    try { title = ChannelStore.getChannel(anchor.channel_id)?.name || title; } catch { /* Fallback title. */ }

    const d = document.createElement("dialog");
    dialog = d;
    d.style.cssText = "position:fixed;inset:0;margin:auto;max-height:85vh;width:min(760px,92vw);max-width:92vw;box-sizing:border-box;background:#24252c;color:#e6e6ec;border:1px solid #42434d;border-radius:13px;padding:20px;font:14px/1.4 system-ui;z-index:100000";
    d.setAttribute("aria-label", "ChatCapsule export");
    const style = document.createElement("style");
    style.textContent = "dialog[aria-label='ChatCapsule export']::backdrop{background:#000a}";
    const heading = document.createElement("h2");
    heading.textContent = "ChatCapsule · " + title;
    heading.style.cssText = "font-size:21px;margin:0 0 4px;overflow-wrap:anywhere";
    const description = document.createElement("p");
    description.textContent = `${center} before · selected message · ${records.length - center - 1} after. Only already-loaded messages. If fewer than 40 are available, scroll near the message and reopen.`;
    description.style.cssText = "color:#b0b4c1;margin:0 0 12px";
    const count = document.createElement("p");
    count.setAttribute("aria-live", "polite");
    count.style.cssText = "color:#bcb6ff;margin:8px 0;font-weight:600";
    const rows = document.createElement("div");
    rows.style.cssText = "max-height:46vh;overflow:auto;background:#18191f;border-radius:8px;padding:6px;min-height:60px";
    const inputs: HTMLInputElement[] = [];
    let last = -1;
    const update = () => {
        const n = inputs.filter(b => b.checked).length;
        count.textContent = n + " / " + inputs.length + " selected";
        for (const b of [txt, html]) {
            b.disabled = n === 0;
            b.style.opacity = n ? "1" : ".5";
        }
    };
    const selected = () => records.filter((_, i) => inputs[i].checked);
    const txt = button("Download TXT", () => download(title, "txt", selected()));
    const html = button("Download HTML", () => download(title, "html", selected()), true);
    records.forEach((m, i) => {
        const label = document.createElement("label");
        label.style.cssText = "display:flex;gap:12px;padding:10px;align-items:flex-start;border-bottom:1px solid #30313b;cursor:pointer" +
            (i === center ? ";background:#35344b;border:1px solid #7973c3;border-radius:6px" : "");
        const check = document.createElement("input");
        check.type = "checkbox";
        check.checked = true;
        check.style.cssText = "margin-top:4px;accent-color:#7984ff";
        inputs.push(check);
        check.addEventListener("click", event => {
            if (event.shiftKey && last >= 0) {
                for (let j = Math.min(last, i); j <= Math.max(last, i); j++) inputs[j].checked = check.checked;
            }
            last = i;
            update();
        });
        const detail = document.createElement("div");
        detail.style.cssText = "min-width:0;flex:1;overflow-wrap:anywhere";
        const name = document.createElement("strong");
        name.textContent = (i === center ? "★ Anchor · " : "") + m.author + " · " + new Date(m.timestamp).toLocaleString();
        name.style.color = "#c6c1ff";
        const body = document.createElement("div");
        body.style.cssText = "white-space:pre-wrap;color:#dbdee1";
        const preview = [m.body, ...m.attachments.map(a => "▧ " + a)].filter(Boolean).join("\n") || "(no text)";
        body.textContent = preview.length > 500 ? preview.slice(0, 500) + "…" : preview;
        detail.append(name, body);
        label.append(check, detail);
        rows.append(label);
    });
    const selections = document.createElement("div");
    selections.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0";
    const choose = (radius: number) => { inputs.forEach((b, i) => b.checked = Math.abs(i - center) <= radius); last = -1; update(); };
    selections.append(button("±30 messages", () => choose(30)), button("±40 messages", () => choose(40)),
        button("Only anchor", () => choose(0)), button("Deselect all", () => { inputs.forEach(b => b.checked = false); last = -1; update(); }));
    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px";
    actions.append(txt, html, button("Close", closeDialog));
    d.append(style, heading, description, selections, rows, count, actions);
    d.addEventListener("close", () => { d.remove(); if (dialog === d) dialog = undefined; }, { once: true });
    document.body.append(d);
    update();
    try { d.showModal(); } catch { d.remove(); dialog = undefined; reportFailure(); }
}

const patch: NavContextMenuPatchCallback = (children, props: { message?: Message; }) => {
    const m = props?.message;
    if (!m?.channel_id || !eligible(m, m.channel_id) || !rowFor(m)) return;
    children.push(
        <Menu.MenuGroup key="chat-capsule">
            <Menu.MenuItem id="chat-capsule-export" label="ChatCapsule: export around message" action={() => {
                if (pending) clearTimeout(pending);
                pending = setTimeout(() => {
                    pending = undefined;
                    guard(() => openReview(m));
                }, 0);
            }} />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "ChatCapsule",
    description: "Manually export up to 40 loaded messages before and after the selected message. Local TXT or HTML. No history requests.",
    authors: [{ name: "mercurial", id: 940878510673768520n }, { name: "Mia", id: 0n }],
    contextMenus: { message: patch },
    stop() {
        if (pending) clearTimeout(pending);
        pending = undefined;
        closeDialog();
    }
});
