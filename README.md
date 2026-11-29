# My Friends Won't Play Vic 3 — AI Great Powers

**Steam Workshop:** https://steamcommunity.com/sharedfiles/filedetails/?id=3846996908  
**Hosted Web Bridge:** https://myfriendswontplayvic3.pages.dev

Live AI-powered diplomacy for **Victoria 3 (1.15.x)**. Great Powers think, negotiate, propose treaties, react to wars, and talk back to you directly inside the game using your own LLM API key (e.g. Google Gemini, OpenAI, Anthropic, OpenRouter, Groq, or a local model).

---

## Repository Structure

There is **no build step, no compiled executable, and no minified/obfuscated code**:

- [`mod/`](mod/) — Exact source of the Steam Workshop Victoria 3 mod (plain Paradox script, `.gui`, `.yml`, and textures).
- [`web/`](web/) — Exact source of the browser bridge (`web/index.html` is a single unminified HTML/JS file + static UI/flag/voice assets in `web/assets/`).

---

## Running Your Own Local Copy (Self-Hosting)

If you prefer auditing the code and running everything locally instead of using the hosted Cloudflare Pages URL:

### 1. Install the mod locally
Copy the `mod/` folder into your Victoria 3 local mod directory:
```text
Documents/Paradox Interactive/Victoria 3/mod/my_friends_wont_play_vic3/
```
Then add and enable it in the Paradox Launcher (or subscribe on Steam Workshop — both contain the exact same files).

### 2. Serve `web/` locally
Because the browser's **File System Access API** requires a secure context (`https://` or `http://localhost`), serve `web/` on `localhost` using any static HTTP server:

```bash
cd web
python -m http.server 8000
```
*(Or `npx serve web -l 8000`.)*

Then open **`http://localhost:8000`** in **Chrome or Edge** (or Brave with `brave://flags/#file-system-access-api` enabled), select your `Documents/Paradox Interactive/Victoria 3` folder, paste your API key, and launch Victoria 3.

---

## How It Works & Security / Privacy

- **100% client-side:** The web bridge runs entirely inside your browser. There is no backend server of ours in between.
- **API keys:** Stored only in your browser's local storage and sent directly from your browser to the AI provider you select.
- **Local files accessed:** Through the browser's File System Access API (restricted to the single `Documents/Paradox Interactive/Victoria 3` directory you grant permission to), the page:
  - **Reads** `logs/debug.log` (where the mod writes structured game-state snapshots and player chat messages).
  - **Writes** `gui/ai_live_*.gui`, `localization/*/replace/ai_dynamic_l_*.yml`, and `ai_bridge/*` so Victoria 3 updates live dialogs, treaties, and events in-game.
  - Includes a built-in **Remove** button to delete all bridge-generated files cleanly when you disable the mod.
- **Achievements:** Victoria 3 supports achievements with mods enabled (as long as debug console / country switching is not used).

---

*Built for Victoria 3 1.15.x.*
