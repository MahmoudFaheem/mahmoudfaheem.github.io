(function () {
  const KB_URL = "bio-kb.json";
  let entries = [];

  const STOP_WORDS = new Set([
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "can", "could", "would", "should", "will",
    "what", "who", "where", "when", "how", "why", "tell", "give", "know",
    "me", "my", "us", "our", "about", "of", "on", "in", "to", "for",
    "and", "or", "with", "at", "by", "from", "this", "that", "it", "its"
  ]);

  const PERSON_PRONOUNS = new Set([
    "him", "his", "he", "himself", "you", "your", "yourself",
    "mahmoud", "faheem", "owner", "author", "researcher", "person"
  ]);

  const SYNONYMS = {
    study: ["education", "degree", "university", "msc", "diploma"],
    studied: ["education", "degree", "university", "msc", "diploma"],
    school: ["education", "university", "cairo", "ain shams"],
    college: ["education", "university", "cairo", "ain shams"],
    degree: ["education", "bpharm", "msc", "diploma"],
    degrees: ["education", "bpharm", "msc", "diploma"],
    job: ["experience", "teaching", "mti", "intern"],
    work: ["experience", "projects", "amr", "coctail", "resistome-lab"],
    works: ["experience", "projects", "amr", "coctail", "resistome-lab"],
    career: ["experience", "teaching", "mti"],
    project: ["amr-portal", "coctail", "resistome-lab"],
    projects: ["amr-portal", "coctail", "resistome-lab"],
    database: ["amr-portal", "b-lac", "gene hunters", "coctail"],
    databases: ["amr-portal", "b-lac", "gene hunters", "coctail"],
    code: ["resistome-lab", "github", "pipelines"],
    tool: ["resistome-lab", "pipelines", "blastp"],
    tools: ["resistome-lab", "pipelines", "blastp"],
    skill: ["resistome-lab", "bioinformatics", "metagenomics"],
    skills: ["resistome-lab", "bioinformatics", "metagenomics"],
    talk: ["slides", "presentations", "iscb"],
    talks: ["slides", "presentations", "iscb"],
    deck: ["slides", "presentations"],
    decks: ["slides", "presentations"],
    lecture: ["slides", "teaching", "mti"],
    paper: ["coctail", "iscb", "pubmed"],
    papers: ["coctail", "iscb", "pubmed"],
    reach: ["contact", "email", "linkedin", "github"],
    mail: ["contact", "email"],
    social: ["contact", "linkedin", "github", "twitter", "x"]
  };

  function normalizeQuery(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenize(text) {
    const raw = normalizeQuery(text).split(" ").filter(Boolean);
    const expanded = [];
    let mentionsPerson = false;

    for (const tok of raw) {
      if (PERSON_PRONOUNS.has(tok)) {
        mentionsPerson = true;
        continue;
      }
      if (STOP_WORDS.has(tok)) continue;
      expanded.push(tok);
      if (SYNONYMS[tok]) expanded.push(...SYNONYMS[tok]);
    }
    return { tokens: [...new Set(expanded)], mentionsPerson, raw };
  }

  function isFuzzyMatch(a, b) {
    if (a === b) return true;
    if (a.length >= 4 && b.length >= 4) {
      if (a.startsWith(b) || b.startsWith(a)) return true;
      if (Math.abs(a.length - b.length) <= 1) {
        let diff = 0;
        const minLen = Math.min(a.length, b.length);
        for (let i = 0; i < minLen; i++) {
          if (a[i] !== b[i]) diff++;
          if (diff > 1) return false;
        }
        return true;
      }
    }
    return false;
  }

  function scoreEntry(tokens, entry) {
    if (!tokens.length) return 0;
    const kwList = (entry.keywords || []).map((k) => k.toLowerCase());
    const titleWords = normalizeQuery(entry.title).split(" ").filter(Boolean);
    const answerText = (entry.answer || "").toLowerCase();
    let score = 0;

    for (const tok of tokens) {
      if (kwList.some((k) => k === tok)) score += 6;
      else if (kwList.some((k) => k.includes(tok) || isFuzzyMatch(tok, k))) score += 4;
      if (titleWords.some((w) => isFuzzyMatch(tok, w))) score += 3;
      if (answerText.includes(tok)) score += 1;
    }
    return score;
  }

  function answerQuestion(query) {
    if (!entries.length) {
      return {
        text: "Knowledge base is still loading. Please try again in a moment.",
        links: []
      };
    }

    const qNorm = normalizeQuery(query);
    if (/^(hi|hello|hey|salam|marhaba)\b/.test(qNorm)) {
      return {
        text: "Hi! Ask me anything about Mahmoud Faheem — his background, education, MTI teaching, B-LAC / GENE HUNTERS database, COCTAIL hub, Resistome-Lab, slide decks, or contact info.",
        links: [{ url: "cv.html", title: "View CV" }]
      };
    }

    const { tokens, mentionsPerson } = tokenize(query);

    // Broad person questions like "What do you know about him?" or "Who is he?"
    if (!tokens.length && mentionsPerson) {
      const idEntry = entries.find((e) => e.id === "identity") || entries[0];
      const eduEntry = entries.find((e) => e.id === "education");
      const combined = eduEntry
        ? `${idEntry.answer} ${eduEntry.answer}`
        : idEntry.answer;
      return {
        text: combined,
        links: [
          { url: idEntry.url, title: idEntry.title },
          { url: "research.html", title: "Research & Projects" },
          { url: "cv.html", title: "Full CV" }
        ]
      };
    }

    const ranked = entries
      .map((entry) => ({ entry, score: scoreEntry(tokens, entry) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    if (!ranked.length) {
      const fallback = entries.find((e) => e.id === "identity");
      if (mentionsPerson && fallback) {
        return {
          text: fallback.answer,
          links: [{ url: fallback.url, title: fallback.title }]
        };
      }
      return {
        text: "I couldn't find an exact match for that. Try asking about his education, experience, B-LAC / GENE HUNTERS, COCTAIL, Resistome-Lab, slide decks, or email.",
        links: [{ url: "cv.html", title: "Open CV" }]
      };
    }

    // If two topics both score strongly (e.g. "his education and projects"), combine them
    const top = ranked[0];
    const second = ranked[1];
    if (second && second.score >= top.score * 0.7 && second.score >= 4) {
      return {
        text: `${top.entry.answer}\n\n${second.entry.answer}`,
        links: [
          { url: top.entry.url, title: top.entry.title },
          { url: second.entry.url, title: second.entry.title }
        ]
      };
    }

    return {
      text: top.entry.answer,
      links: [{ url: top.entry.url, title: top.entry.title }]
    };
  }

  function mountWidget() {
    const style = document.createElement("style");
    style.textContent = `
      .mf-chat-fab{position:fixed;right:20px;bottom:20px;z-index:90;border:1px solid rgba(255,255,255,.25);background:#fff;color:#050505;border-radius:999px;padding:12px 18px;font:700 12px/1 "JetBrains Mono",monospace;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.45)}
      .mf-chat-panel{position:fixed;right:20px;bottom:76px;z-index:90;width:min(390px,calc(100vw - 2rem));max-height:72dvh;display:none;flex-direction:column;background:#111318;color:#f5f7fa;border:1px solid rgba(255,255,255,.16);border-radius:20px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.65)}
      .mf-chat-panel.open{display:flex}
      .mf-chat-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.1);font:700 12px/1.2 "JetBrains Mono",monospace;text-transform:uppercase;letter-spacing:.12em}
      .mf-chat-log{padding:14px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.45}
      .mf-msg{padding:10px 12px;border-radius:14px;max-width:92%;white-space:pre-line}
      .mf-msg.user{align-self:flex-end;background:#ffffff;color:#050505;font-weight:500}
      .mf-msg.bot{align-self:flex-start;background:#1c2029;border:1px solid rgba(255,255,255,.08)}
      .mf-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
      .mf-links a{color:#6aa8b4;text-decoration:underline;font-family:"JetBrains Mono",monospace;font-size:11.5px}
      .mf-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid rgba(255,255,255,.08);background:#0f1116}
      .mf-chip{background:#1c2029;color:#d6dce8;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:5px 10px;font-size:11px;cursor:pointer}
      .mf-chip:hover{background:#272d3a}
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
        <div class="mf-msg bot">Ask anything about Mahmoud — his research, MSc/MTI roles, B-LAC / GENE HUNTERS, COCTAIL, Resistome-Lab, or slide decks.</div>
      </div>
      <div class="mf-chips">
        <button type="button" class="mf-chip" data-q="What do you know about him?">About him</button>
        <button type="button" class="mf-chip" data-q="Where did he study?">Education</button>
        <button type="button" class="mf-chip" data-q="Tell me about his projects">Projects</button>
        <button type="button" class="mf-chip" data-q="How can I contact him?">Contact</button>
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

    const appendMsg = (role, text, links) => {
      const div = document.createElement("div");
      div.className = `mf-msg ${role}`;
      div.textContent = text;
      if (links && links.length) {
        const wrap = document.createElement("div");
        wrap.className = "mf-links";
        for (const l of links) {
          const a = document.createElement("a");
          a.href = l.url;
          a.textContent = `${l.title || "View source"} ->`;
          if (l.url.startsWith("http")) {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
          }
          wrap.appendChild(a);
        }
        div.appendChild(wrap);
      }
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    };

    const ask = (q) => {
      appendMsg("user", q);
      const res = answerQuestion(q);
      appendMsg("bot", res.text, res.links);
    };

    btn.addEventListener("click", () => {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) input.focus();
    });
    panel.querySelector("#mfChatClose").addEventListener("click", () => panel.classList.remove("open"));
    panel.querySelectorAll(".mf-chip").forEach((chip) => {
      chip.addEventListener("click", () => ask(chip.getAttribute("data-q")));
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      ask(q);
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
