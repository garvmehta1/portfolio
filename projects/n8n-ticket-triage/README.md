# Support Ticket Triage & Reply Draft

A beginner-friendly n8n automation prototype for sorting synthetic customer support tickets and drafting replies for **human review**. This is a learning project, not a deployed customer-support service.

## Workflows

- [offline-demo.json](offline-demo.json): deterministic rule-based demo; no model, API key, paid service or external request.
- [local-ai.json](local-ai.json): sends a synthetic ticket to a local Ollama language model; validates the returned JSON before presenting a draft.
- [test-workflows.cjs](test-workflows.cjs): tests the Code-node logic with mocked n8n inputs.

### Flow

Manual Trigger → Sample Ticket → Validate input → Classify and draft → Human review

The AI version uses an HTTP Request and a separate output-validation node. Both return a ticket ID, category, priority, summary, reply draft, mode and `requiresHumanReview: true`. Neither sends replies, changes records or runs on a schedule.

## Run the offline demo

1. Open an existing n8n instance (or set up n8n locally using its [official installation guide](https://docs.n8n.io/hosting/installation/)).
2. Create a workflow, open its menu and select **Import from File**; choose `offline-demo.json`.
3. Execute manually, then inspect the final node. Edit the Sample Ticket node to try a different fictional message.

Example: “My invoice shows duplicate charges and I need help.” → billing, high priority, review required.

## Run the local AI version

1. Install [Ollama](https://ollama.com/) on your computer, start it and run `ollama pull llama3.2`.
2. Import `local-ai.json` into a locally running n8n instance.
3. Execute manually. The request uses `http://localhost:11434/api/chat`. If n8n runs inside Docker, use the host address reachable from that container (e.g. `http://host.docker.internal:11434/api/chat` on macOS); don't expose Ollama publicly.
4. Read the final node output; review the draft, accuracy and policy compliance yourself. If malformed output is returned, the validator stops the workflow.

No paid API key is required for the local model, but installation, download, computing resources and your own n8n setup are required. Use fictional data only. Do not enter customer credentials or real tickets; local processing is not a substitute for security or privacy review.

## Tests

From this folder, with Node.js installed:

```sh
node test-workflows.cjs
```

The tests exercise graph structure, JavaScript classification, validation, request construction and mocked model responses. They do not run n8n or the Ollama model itself; full import and end-to-end execution still need to be verified locally.

## Learning goals

Workflow design, JavaScript data transformations, JSON validation, HTTP requests, structured model responses and human-in-the-loop review. AI output structure validation does not guarantee factual accuracy or safety.

## Version 2 — batch evaluation

[benchmark-v2.json](benchmark-v2.json) compares the original rule-based classifier with the local AI classifier (with an explicit label policy) across eight fictional support tickets. It is a separate workflow; your original files remain unchanged.

1. Keep Ollama running with `llama3.2` already downloaded.
2. Import `benchmark-v2.json` as a new workflow and execute manually. Requests are batched one at a time; allow time for eight inferences.
3. Open **Compare Results**, choose JSON output, and inspect `ruleBased`, `ai`, `validAiResponses` and `rows`. Review each draft yourself. No replies are sent.

The report scores category, priority and both labels together, with all eight cases in each denominator. Invalid/missing AI responses are counted as incorrect. The expected labels are assigned by hand and are not included in model requests. The synthetic dataset is intentionally small, with examples where simple keyword rules can miss the intent. It is not representative of production traffic and does not measure draft quality. Results may vary with the local model. Model-reported duration is shown per ticket where available.

Run the additional mocked tests with `node test-benchmark.cjs`. The original two workflows were observed completing successfully in the local n8n editor on 23 December 2026. Version 2 JavaScript logic was tested using mocked responses; its full n8n/Ollama batch execution remains to be verified on the Mac. No actual AI accuracy score is claimed yet.
