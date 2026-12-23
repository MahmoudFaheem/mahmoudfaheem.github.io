(function () {
  const KB_URL = "bio-kb.json";
  let entries = [];

  const STOP_WORDS = new Set([
    "a", "an", "the", "is", "are", "was", "were", "do", "does", "did",
    "what", "who", "where", "when", "how", "about", "me", "my", "your",
    "on", "in", "to", "for", "of", "and", "or", "with"
  ]);

  function tokenize(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((t) => t && !STOP_WORDS.has(t));
  }

  function scoreEntry(query, entry) {
    const qTokens = tokenize(query);
    if (!qTokens.length) return 0;
    const hay = `${entry.title} ${entry.keywords.join(" ")} ${entry.answer}`.toLowerCase();
    let score = 0;

    for (const tok of qTokens) {
      if (entry.keywords.some((k) => k.toLowerCase().includes(tok))) score += 4;
      if (entry.title.toLowerCase().includes(tok)) score += 3;
      if (hay.includes(tok)) score += 1;
    }
    return score;
  }

  function answerQuestion(query) {
    if (!entries.length) {
      return {
        text: "Knowledge base is still loading. Please try again in a moment.",
        url: null,
        title: null
      };
    }

    const ranked = entries
      .map((e) => ({ entry: e, score: scoreEntry(query, e) }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    if (!best || best.score === 0) {
      return {
        text: "I don't have a verified match for that in your profile yet. Try asking about your MSc, MTI teaching, B-LAC/GENE HUNTERS, COCTAIL, Resistome-Lab, slide decks, or contact info.",
        url: "cv.html",
        title: "Open CV"
      };
    }
    return {
      text: best.entry.answer,
      url: best.entry.url,
      title: best.entry.title
    };
  }

  function mountWidget() {
    const style = document.createElement("style");
    style.textContent = `
      .mf-chat-fab{position:fixed;right:20px;bottom:20px;z-index:90;border:1px solid rgba(255,255,255,.25);background:#fff;color:#050505;border-radius:999px;padding:12px 18px;font:700 12px/1 "JetBrains Mono",monospace;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.45)}
      .mf-chat-panel{position:fixed;right:20px;bottom:76px;z-index:90;width:min(380px,calc(100vw - 2.5rem));max-height:70dvh;display:none;flex-direction:column;background:#111318;color:#f5f7fa;border:1px solid rgba(255,255,255,.16);border-radius:20px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.65)}
      .mf-chat-panel.open{display:flex}
      .mf-chat-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.1);font:700 12px/1.2 "JetBrains Mono",monospace;text-transform:uppercase;letter-spacing:.12em}
      .mf-chat-log{padding:14px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.45}
      .mf-msg{padding:10px 12px;border-radius:14px;max-width:92%}
      .mf-msg.user{align-self:flex-end;background:#ffffff;color:#050505;font-weight:500}
      .mf-msg.bot{align-self:flex-start;background:#1c2029;border:1px solid rgba(255,255,255,.08)}
      .mf-msg a{display:inline-block;margin-top:6px;color:#6aa8b4;text-decoration:underline;font-family:"JetBrains Mono",monospace;font-size:11.5px}
      .mf-chat-form{display:flex;gap:8px;padding:10px;border-top:1px solid rgba(255,255,255,.1);background:#0b0d11}
      .mf-chat-form input{flex:1;background:#181b22;color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:10px 14px;font-size:13px}
      .mf-chat-form button{background:#fff;color:#050505;border:0;border-radius:999px;padding:0 16px;font:700 11px/1 "JetBrains Mono",monospace;text-transform:uppercase;cursor:pointer}
    `;
    document.head.appendChild(style);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mf-chat-fab";
    btn.textContent = "Ask Bio AI";

    const panel = document.createElement("section");
    panel.className = "mf-chat-panel";
    panel.setAttribute("aria-label", "Portfolio Q&A Assistant");
    panel.innerHTML = `
      <div class="mf-chat-head">
        <span>Ask About Mahmoud</span>
        <button type="button" id="mfChatClose" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer" aria-label="Close chat">&times;</button>
      </div>
      <div class="mf-chat-log" id="mfChatLog">
        <div class="mf-msg bot">Ask anything about my research, MSc/MTI roles, B-LAC/GENE HUNTERS, COCTAIL, Resistome-Lab, or slide decks.</div>
      </div>
      <form class="mf-chat-form" id="mfChatForm">
        <input id="mfChatInput" type="text" placeholder="Ask a question..." autocomplete="off" required />
        <button type="submit">Send</button>
      </form>
    `;

    document.body.append(btn, panel);

    const log = panel.querySelector("#mfChatLog");
    const form = panel.querySelector("#mfChatForm");
    const input = panel.querySelector("#mfChatInput");

    const appendMsg = (role, text, linkUrl, linkLabel) => {
      const div = document.createElement("div");
      div.className = `mf-msg ${role}`;
      div.textContent = text;
      if (linkUrl) {
        const a = document.createElement("a");
        a.href = linkUrl;
        a.textContent = `${linkLabel || "View source"} ->`;
        if (linkUrl.startsWith("http")) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        div.appendChild(document.createElement("br"));
        div.appendChild(a);
      }
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    };

    btn.addEventListener("click", () => {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) input.focus();
    });
    panel.querySelector("#mfChatClose").addEventListener("click", () => panel.classList.remove("open"));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      appendMsg("user", q);
      input.value = "";
      const res = answerQuestion(q);
      appendMsg("bot", res.text, res.url, res.title);
    });
  }

  fetch(KB_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("KB fetch failed"))))
    .then((data) => {
      entries = Array.isArray(data.entries) ? data.entries : [];
    })
    .catch(() => {
      entries = [];
    });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountWidget);
  } else {
    mountWidget();
  }
})();
