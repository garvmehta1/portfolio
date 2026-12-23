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

Run the additional mocked tests with `node test-benchmark.cjs`. The original two workflows were observed completing successfully in the local n8n editor on 23 December 2026. Version 2's logic tests passed, and the full eight-ticket batch was observed completing on the Mac on 23 December 2026. The results below are calculated from the eight local Ollama responses shared by the project owner.


### Observed evaluation — 23 December 2026

Model: Llama 3.2 via local Ollama; eight synthetic tickets, hand-labelled expected categories and priorities.

| Metric | Rule-based baseline | Local AI |
| --- | --- | --- |
| Category correct | 4/8 (50%) | 5/8 (62.5%) |
| Priority correct | 6/8 (75%) | 6/8 (75%) |
| Both correct | 4/8 (50%) | 4/8 (50%) |
| Structurally valid AI responses | — | 8/8 |

Mean Ollama-reported total duration: approximately 6.98 seconds per ticket (not the total batch wall-clock time).

The AI recognized the export freeze and suspected unauthorized access, but misclassified the duplicate charge, password reset and subscription pricing examples; it also under-prioritized duplicate charges and account lockout. The baseline correctly recognized the duplicate charge and password reset. Neither method won on combined accuracy in this small sample.

**Draft review findings:** One AI draft requested account credentials, another claimed support was available 24/7 without evidence, and a password-reset draft implied a reset link existed. These drafts must not be sent. Schema validation alone did not detect those errors. Future work should enforce safe response templates, block credential requests and unsupported claims, and route security and billing edge cases to human review. These results are a demonstration on a small synthetic test set, not a claim of production accuracy.
