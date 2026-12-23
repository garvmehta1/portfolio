# Ticket Studio — Version 4

Local-first support-ticket triage dashboard, extending the V3 hybrid classifier. A single-user learning prototype for **fictional tickets only**. No paid API key, SaaS account, or npm dependencies are required for this dashboard.

## Run on your MacBook

1. Keep Ollama open and confirm your model: `ollama list`. If needed: `ollama pull llama3.2`.
2. Start your existing n8n instance in a separate Terminal (keep it running). Open http://localhost:5678.
3. Create a fresh workflow and import [webhook-v4.json](webhook-v4.json) via **Import from File**. Save and publish/activate it so the production webhook is active. Do not replace V1–V3.
4. In another Terminal, from the cloned portfolio:

   ```sh
   git pull
   cd projects/n8n-ticket-triage/v4
   node server.cjs
   ```

5. Open **http://127.0.0.1:4173**. Load synthetic samples or create a ticket; select **Local n8n + Ollama** to exercise inference. The status explicitly distinguishes actual model results from offline demo and fallback.
6. Select a ticket, inspect its labels, flags and controlled draft, then approve or reject. Approved replies can be copied, but nothing is sent. Reload to see saved decisions.

If using an n8n test URL instead, click **Listen for test event** in the Webhook node and start the dashboard with `N8N_TEST=1 node server.cjs` (test listener typically accepts one request). For Docker on macOS, edit only the **Local Ollama** node URL to `http://host.docker.internal:11434/api/chat` if required. Native local n8n uses localhost. Do not expose either local service to the Internet.

## Offline portfolio demo

Open [index.html](index.html) locally, or use the static page if GitHub Pages is enabled. Load sample tickets and test the complete human-review UI without n8n, Ollama or a backend. Static demo data is stored in browser local storage; the local-server queue is separate. Live inference is disabled outside the local server. No fake AI results are shown.

## Architecture

Browser → localhost Node HTTP API → n8n POST webhook → Ollama structured JSON → deterministic safety policy → local JSON queue → human decision.

- [policy.js](policy.js): input bounds, limited labelled-secret/email redaction, category rules, explicit risk overrides, controlled reply templates, model-output validation and flags.
- [webhook-v4.json](webhook-v4.json): generated n8n workflow with shared policy embedded in Code nodes. Re-generate after policy changes with `node generate-workflow.cjs`, then re-import.
- [server.cjs](server.cjs): binds to loopback only, guards browser writes by origin, accepts only a fixed local webhook, reconstructs the controlled draft independent of the webhook draft, persists ticket and review decisions atomically. A disconnected or malformed model response uses the labelled rule fallback.
- [app.js](app.js): searchable/filterable queue, counts, sample data, detail view and explicit review gates. A draft cannot be copied via the UI until approved; approval never sends it.

V4 separates policy-confirmed urgent issues from a model's suggested escalation; the latter is shown as a review warning, not automatically labelled high. Every ticket requires human review. Rules and heuristic flagging are incomplete and may misclassify issues. No V4 accuracy improvement is claimed without a new labelled evaluation.

## Verification

From this directory: `node test-v4.cjs` (requires Node.js 18+, uses temporary data and a local mock webhook on port 5678; **stop your n8n service before running this test**, then restart it). Tested Code nodes, redaction, rules, unsafe model draft exclusion, escalation distinction, HTTP fallback, origin restriction, approval/rejection, repeated decision rejection, and persistence across restart. V1–V3 tests remain intact. Real n8n/Ollama import and execution on the Mac are still to be verified. Browser visual/interaction testing was not completed because the build environment lacked a working Chromium binary.

## Limitations and privacy

Local single-user prototype, not production-ready. No authentication, multi-user identity, encryption at rest, SLA tracking, or external ticket/email integration. Do not run on a public server or use real customer data. Local queue file `.tickets.json` is ignored by Git and stores redacted messages and decisions; redaction is limited, not comprehensive. n8n may retain data depending on instance settings; the workflow requests no saved execution data, but verify local instance retention settings. Never submit secrets. Delete the local queue file (while the server is stopped) to clear the local data. Hardware, network/download and electricity costs are not included.

Built using HTML, CSS, JavaScript, Node.js, n8n and Ollama.
