# AgentPay Voice Agent

Python [LiveKit Agents](https://github.com/livekit/agents) worker for realtime voice purchase prompts.

## Flow

1. User clicks **LiveKit** mic in the web app.
2. Browser joins a LiveKit room (token from `POST /api/livekit/token`).
3. This worker joins the same room as a voice agent.
4. User speaks their purchase request.
5. Agent calls `submit_purchase_prompt` → publishes JSON on data topic `purchase_prompt`.
6. Web app fills the prompt and auto-runs the purchase agent.

## Setup

**Requires Python 3.10 or newer.** Python 3.9 will fail on `aiohttp` / `livekit-agents` imports.

```bash
cd services/voice-agent
py -3.11 -m venv .venv
.venv\Scripts\activate   # Windows
# source .venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
```
Copy env vars into `services/voice-agent/.env` (or export from repo root):

```bash
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
DEEPSEEK_API_KEY=...
OPENAI_API_KEY=...   # optional, for Whisper STT
```

Also add the same `LIVEKIT_*` vars to `apps/web/.env.local` for the token API.

## Run

```bash
python agent.py dev
```

### Windows: `onnxruntime` DLL error

If you see `ImportError: DLL load failed while importing onnxruntime_pybind11_state`:

```bash
pip install "onnxruntime==1.19.2" --force-reinstall
python agent.py dev
```

`requirements.txt` pins this version on Windows. If it still fails, install the
[Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist)
(x64), then retry. The agent can also run without VAD (you'll see a warning).

In another terminal, start the web app:

```bash
cd apps/web
npm run dev
```

## Notes

- STT uses OpenAI Whisper via the LiveKit OpenAI plugin when `OPENAI_API_KEY` is set.
- LLM uses DeepSeek when `DEEPSEEK_API_KEY` is set.
- Without LiveKit env vars, the web UI falls back to browser speech recognition, then a demo prompt.
