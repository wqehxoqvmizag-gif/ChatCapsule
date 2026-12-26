import assert from "node:assert/strict";
import { build } from "esbuild";

class Element extends EventTarget {
    constructor(tag) { super(); this.tagName = tag; this.children = []; this.style = {cssText: ""}; this.checked = false; this.open = false; }
    append(...children) { for(const child of children){child.parent = this; this.children.push(child)} }
    setAttribute() {}
    remove() { if(this.parent) this.parent.children=this.parent.children.filter(c=>c!==this); this.parent=undefined; }
    showModal() { if(globalThis.rejectModal) throw new Error("mock modal unavailable"); this.open=true; }
    close() {this.open=false; this.dispatchEvent(new Event("close"))}
    click() {
        if(this.tagName==="input") this.checked=!this.checked;
        if(this.tagName==="a") globalThis.downloaded=this.download;
        else this.dispatchEvent(new Event("click"));
    }
    querySelectorAll(selector) {
        const out=[];
        const walk=e=>{for(const child of e.children){if(child.tagName===selector || (selector==='[id^="chat-messages-"]' && child.id?.startsWith("chat-messages-")))out.push(child);walk(child)}};
        walk(this);return out;
    }
}
const body=new Element("body"), chat=new Element("ol"), anchorRow=new Element("li");
chat.append(anchorRow);
anchorRow.closest=()=>chat;
anchorRow.id="chat-messages-777-200";
globalThis.document={body,createElement:t=>new Element(t),getElementById:id=>id===anchorRow.id?anchorRow:null};
globalThis.h=(tag,props,...children)=>({tag,props,children});
const records=Array.from({length:200},(_,i)=>({id:String(i+100), channel_id:"777", author:{id:"1",username:"Tester"},timestamp:new Date("2026-01-01"),content:"message "+(i+100)+" ||hidden||",attachments:[]}));
records.push({...records[0],id:"201",channel_id:"888",content:"wrong-channel"});
const anchor=records[100];
let cache={_array:records}, notifications=0, cacheReads=0, shownBlob;
globalThis.stores={
    ChannelStore:{getChannel:()=>({name:"mock chat",guild_id:"1"})},
    GuildMemberStore:{getMember:()=>null},
    MessageStore:{getMessages:id=>{assert.equal(id,"777");cacheReads++;return cache;},getMessage:(c,id)=>records.find(m=>m.id===id&&m.channel_id===c)},
    Menu:{MenuGroup:"group",MenuItem:"item"},showToast:()=>notifications++
};
const b=await build({entryPoints:["src/userplugins/chatCapsule/index.tsx"],bundle:true,write:false,format:"esm",platform:"node",jsxFactory:"h",
    plugins:[{name:"mock",setup(b){b.onResolve({filter:/^(@utils\/types|@webpack\/common)$/},a=>({path:a.path,namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},a=>({contents:a.path==="@utils/types"?"export default x=>x;":"export const {ChannelStore,GuildMemberStore,MessageStore,Menu,showToast}=globalThis.stores;",loader:"js"}))}}]});
const {default:plugin}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
const menus=[];
plugin.contextMenus.message(menus,{message:anchor});
assert.equal(menus.length,1); assert.equal(menus[0].children.length,1);
assert.equal(cacheReads,0);
const run=async()=>{menus[0].children[0].props.action();await new Promise(r=>setTimeout(r,10));};
const dialog=()=>body.children.find(e=>e.tagName==="dialog");
await run();
assert.equal(dialog().querySelectorAll("input").length,81);
assert.equal(dialog().querySelectorAll("input").filter(e=>e.checked).length,81);
const click=label=>{const e=dialog().querySelectorAll("button").find(e=>e.textContent===label); assert.ok(e,label); e.click()};
click("±30 messages");
assert.equal(dialog().querySelectorAll("input").filter(e=>e.checked).length,61);
URL.createObjectURL=b=>{shownBlob=b;return "blob:test"};URL.revokeObjectURL=()=>{};
click("Download TXT");
const txt=await shownBlob.text();assert.match(txt,/message 170/);assert.match(txt,/message 230/);assert.doesNotMatch(txt,/message 169|message 231|wrong-channel|\|\|hidden\|\|/);
click("Close");assert.equal(dialog(),undefined);
cache={forEach(){throw new Error("invalid cache")}};
await run();assert.equal(dialog().querySelectorAll("input").length,1);click("Close");
globalThis.rejectModal=true;
await run();assert.equal(dialog(),undefined);assert.equal(notifications,1);
plugin.stop();console.log("PASS: one menu, delayed open, 81 max, +/-30, TXT filtering, malformed cache fallback, guarded modal failure");process.exit(0);
