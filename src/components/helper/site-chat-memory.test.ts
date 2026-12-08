import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A fresh module per test is a "reload": memory is gone, only browser storage remains.
async function reload() {
  vi.resetModules();
  return import("@/components/helper/site-chat-memory");
}

const stored = () => Object.keys(sessionStorage).filter((key) => key.startsWith("ppp:pepper:"));

describe("Pepper chat history", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("keeps a chat across a reload, for the same account, until it is cleared", async () => {
    let memory = await reload();
    memory.rememberSiteChat("u1", [{ role: "user", text: "vectors" }, { role: "assistant", text: "Here you go." }]);
    vi.runAllTimers();
    memory = await reload();
    expect(memory.recallSiteChat("u1")).toEqual([{ role: "user", text: "vectors" }, { role: "assistant", text: "Here you go." }]);

    memory.rememberSiteChat("u1", []);
    memory = await reload();
    expect(memory.recallSiteChat("u1")).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it("never stores photos, only that one was sent", async () => {
    let memory = await reload();
    memory.rememberSiteChat("u1", [{ role: "user", text: "Mark my working.", photo: "data:image/jpeg;base64,AAAA" }], "q:igcse:q1");
    vi.runAllTimers();
    expect(sessionStorage.getItem("ppp:pepper:v1:u1")).not.toContain("base64");
    memory = await reload();
    expect(memory.recallSiteChat("u1", "q:igcse:q1")).toEqual([{ role: "user", text: "Mark my working.", photo: memory.PHOTO_SENT }]);
  });

  it("keeps only a visual's title across a reload", async () => {
    let memory = await reload();
    const artifact = { kind: "html" as const, title: "Slider", content: "<input type=range><script>secret()</script>" };
    memory.rememberSiteChat("u1", [{ role: "assistant", text: "Try the slider.", artifacts: [artifact] }]);
    expect(memory.recallSiteChat("u1")[0].artifacts).toEqual([artifact]);
    vi.runAllTimers();
    expect(sessionStorage.getItem("ppp:pepper:v1:u1")).not.toContain("secret()");
    memory = await reload();
    expect(memory.recallSiteChat("u1")[0].artifacts).toEqual([{ kind: "html", title: "Slider", content: "" }]);
  });

  it("never shows one account's chats to another, and deletes them when the account changes", async () => {
    let memory = await reload();
    memory.rememberSiteChat("u1", [{ role: "user", text: "from A" }]);
    vi.runAllTimers();
    memory = await reload();
    expect(memory.recallSiteChat("u2")).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it("deletes every stored chat on sign-out", async () => {
    const memory = await reload();
    memory.rememberSiteChat("u1", [{ role: "user", text: "from A" }]);
    vi.runAllTimers();
    memory.forgetSiteChat();
    expect(stored()).toEqual([]);
    expect(memory.recallSiteChat("u1")).toEqual([]);
  });

  it("keeps one chat id per chat, across a reload, and a new one after Clear chat", async () => {
    let memory = await reload();
    const first = memory.chatSessionId("u1");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    memory.rememberSiteChat("u1", [{ role: "user", text: "hi" }]);
    expect(memory.chatSessionId("u1")).toBe(first);
    expect(memory.chatSessionId("u1", "q:igcse:q1")).not.toBe(first);
    vi.runAllTimers();
    memory = await reload();
    expect(memory.chatSessionId("u1")).toBe(first);

    memory.rememberSiteChat("u1", []);
    expect(memory.chatSessionId("u1")).not.toBe(first);
  });

  it("evicts a chat's id with the chat, and keeps it for a chat that is still kept", async () => {
    const memory = await reload();
    const thread = (n: number) => `q:igcse:q${n}`;
    const ids = new Map<number, string>();
    for (let n = 1; n <= 9; n += 1) {
      ids.set(n, memory.chatSessionId("u1", thread(n)));
      memory.rememberSiteChat("u1", [{ role: "user", text: `q${n}` }], thread(n));
      // Revisit chat 2 often: it stays among the newest.
      memory.rememberSiteChat("u1", [{ role: "user", text: "q2" }, { role: "assistant", text: "ok" }], thread(2));
    }
    expect(memory.recallSiteChat("u1", thread(1))).toEqual([]);
    expect(memory.chatSessionId("u1", thread(1))).not.toBe(ids.get(1));
    expect(memory.chatSessionId("u1", thread(2))).toBe(ids.get(2));
  });

  it("gives an account a new chat id after another account used this device", async () => {
    const memory = await reload();
    const a = memory.chatSessionId("a");
    memory.rememberSiteChat("a", [{ role: "user", text: "hi" }]);
    vi.runAllTimers();
    const b = memory.chatSessionId("b");
    expect(b).not.toBe(a);
    expect(memory.chatSessionId("a")).not.toBe(a);
  });

  it("keeps a guest's chat id in memory only, and drops ids on sign-out", async () => {
    let memory = await reload();
    const guest = memory.chatSessionId(null);
    expect(memory.chatSessionId(null)).toBe(guest);
    expect(stored()).toEqual([]);
    memory.forgetGuestChat();
    expect(memory.chatSessionId(null)).not.toBe(guest);

    const account = memory.chatSessionId("u1");
    memory.forgetSiteChat();
    expect(stored()).toEqual([]);
    memory = await reload();
    expect(memory.chatSessionId("u1")).not.toBe(account);
  });

  it("keeps a guest's site chat and each question's chat apart, in memory only", async () => {
    const memory = await reload();
    const thread = memory.questionThread("igcse", "q1");
    memory.rememberGuestChat([{ role: "user", text: "site" }]);
    memory.rememberGuestChat([{ role: "user", text: "question" }], thread);
    expect(memory.recallGuestChat()).toEqual([{ role: "user", text: "site" }]);
    expect(memory.recallGuestChat(thread)).toEqual([{ role: "user", text: "question" }]);
    expect(memory.chatSessionId(null, thread)).not.toBe(memory.chatSessionId(null));
    vi.runAllTimers();
    expect(stored()).toEqual([]);
    memory.forgetGuestChat();
    expect(memory.recallGuestChat(thread)).toEqual([]);
  });
});
