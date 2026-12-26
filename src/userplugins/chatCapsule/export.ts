export interface SavedMessage {
    id: string;
    author: string;
    username: string;
    color: string;
    timestamp: string;
    edited: boolean;
    bot: boolean;
    body: string;
    reply: string;
    attachments: string[];
}

export function ordered(messages: Iterable<SavedMessage>): SavedMessage[] {
    return [...messages].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]!));

function date(value: string) {
    const d = new Date(value);
    return Number.isNaN(d.valueOf()) ? "Unknown time" : d.toLocaleString();
}

function author(m: SavedMessage) {
    return m.author + (m.username && m.username !== m.author ? " (@" + m.username + ")" : "");
}

export function makeText(title: string, records: SavedMessage[]) {
    return [
        title,
        "Manual excerpt • " + records.length + " messages • UTC timestamps",
        "Only explicitly selected messages. Gaps may exist.",
        "",
        ...ordered(records).map(m => [
            "[" + m.timestamp + "] " + author(m) + (m.bot ? " [APP]" : "") + (m.edited ? " (edited)" : ""),
            m.reply ? "> " + m.reply : "",
            m.body,
            ...m.attachments.map(a => "[Attachment: " + a + "]"),
            ""
        ].filter((line, i) => line || i === 0 || i === 2).join("\n"))
    ].join("\n\n");
}

export function makeHtml(title: string, records: SavedMessage[]) {
    const entries = ordered(records).map(m => {
        const color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#c5bfff";
        const initials = Array.from(m.author.trim()).slice(0, 2).join("").toUpperCase() || "?";
        return `<article><div class="avatar" style="--accent:${color}">${escape(initials)}</div><div class="message">
        ${m.reply ? `<div class="reply">↳ ${escape(m.reply)}</div>` : ""}
        <header><span class="name" style="color:${color}">${escape(m.author)}</span>
        ${m.username && m.username !== m.author ? `<span class="handle">@${escape(m.username)}</span>` : ""}
        ${m.bot ? '<span class="app">APP</span>' : ""}
        <time datetime="${escape(m.timestamp)}" title="${escape(m.timestamp)}">${escape(date(m.timestamp))}</time></header>
        <div class="body">${escape(m.body)}${m.edited ? '<span class="edited"> (edited)</span>' : ""}</div>
        ${m.attachments.map(a => `<div class="attachment">▧ &nbsp;${escape(a)}</div>`).join("")}</div></article>`;
    }).join("\n");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>${escape(title)} — ChatCapsule</title>
    <style>
    :root{color-scheme:dark; font:16px/1.5 system-ui,sans-serif; background:#15161a;color:#dbdee1}
    *{box-sizing:border-box}body{margin:0}.top{position:sticky;top:0;z-index:1;background:#202126;border-bottom:1px solid #34353a;padding:20px max(24px,calc((100vw - 940px)/2))}
    .tag{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#a49cff;font-weight:700}h1{font-size:19px;margin:6px 0;overflow-wrap:anywhere}
    .sub{font-size:12px;color:#a4a8b2}.list{max-width:980px;margin:20px auto 60px;padding:0 12px}
    article{display:grid;grid-template-columns:42px minmax(0,1fr);gap:14px;padding:13px 15px;border-radius:8px}article:hover{background:#202126}
    .avatar{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 23%,#272833);color:var(--accent);font-weight:750;font-size:13px}
    header{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.name{font-weight:650;overflow-wrap:anywhere}.handle,time,.edited{font-size:12px;color:#a2a5af}.app{font-size:10px;font-weight:700;padding:1px 5px;background:#5865f2;color:#fff;border-radius:3px}
    .body,.reply,.attachment{white-space:pre-wrap;overflow-wrap:anywhere}.body{margin-top:3px}.reply{border-left:2px solid #60636d;padding-left:9px;color:#acafba;font-size:13px;margin:0 0 5px}.attachment{max-width:520px;margin-top:8px;padding:10px 12px;background:#26272d;border:1px solid #363840;border-radius:6px;color:#b9c3ff}
    footer{text-align:center;color:#8e929e;font-size:12px;padding:28px 8px} @media(max-width:500px){article{gap:9px;grid-template-columns:34px minmax(0,1fr)}.avatar{width:34px;height:34px}.top{padding:14px}}
    </style></head><body><div class="top"><div class="tag">ChatCapsule / local archive</div><h1>${escape(title)}</h1>
    <div class="sub">${records.length} selected messages · Manual excerpt · Not a complete or authenticated transcript</div></div>
    <main class="list">${entries}<footer>Exported locally. Attachments are named, not downloaded. No remote resources.</footer></main></body></html>`;
}

export function filename(title: string, extension: "txt" | "html") {
    const clean = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/g, "").slice(0, 75).trim();
    return `chat-${clean || "excerpt"}-${new Date().toISOString().slice(0,10)}.${extension}`;
}
