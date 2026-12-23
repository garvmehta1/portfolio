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


## Version 3 — hybrid classification and safer drafts

**Files:** [hybrid-v3.json](hybrid-v3.json) (single ticket), [benchmark-v3.json](benchmark-v3.json) (16-ticket comparison), [test-hybrid-v3.cjs](test-hybrid-v3.cjs) (mocked regression tests). Existing V1 and V2 workflows are preserved.

### Run on the Mac

Keep local n8n and Ollama running with `llama3.2` installed. Import each JSON as a separate new workflow, then execute manually. The single-ticket demo can be inspected at **Hybrid Classify & Safe Draft**. The benchmark runs 16 local model requests, one at a time; allow a few minutes. Inspect **Compare V2 and V3** in JSON view, or copy its output for analysis.

### Design

- Explicit high-priority business rules cover suspected account compromise, account lockout, duplicate payment and data loss. Strong, unambiguous category rules win over contradictory model predictions. The LLM helps resolve ambiguous and otherwise unmatched tickets; failures fall back to rules and human review.
- The model still proposes a category, priority and candidate draft, but only an allowlisted, category-specific response template is exposed as the final draft. Raw model drafts are never used as final replies. Limited heuristics flag possible credential requests, claims about availability or timing, and unsupported completed actions. These flags are not comprehensive; deterministic templates are the actual output safeguard.
- Limited redaction covers email addresses and some labelled secrets before inference. Use fictional tickets only: redaction does not cover all personal information or secrets. Neither workflow sends messages, approves cases, modifies external systems or runs automatically. The approval status is a data field set to pending, not an approval-management UI.
- The same eight V2 examples are scored against the owner-provided observed V2 labels (5/8 category, 6/8 priority, 4/8 both). Eight additional synthetic cases are scored separately; they are development checks, not an independent holdout. Model inputs never contain expected labels or V2 results. The eight original examples informed the V3 rules, so an improved score on them would not establish generalization. The report also shows raw AI accuracy, rule overrides, AI-selected classifications, failed responses, flagged candidate drafts and model-reported timing.

### Verification

```sh
node test-workflows.cjs
node test-benchmark.cjs
node test-hybrid-v3.cjs
```

The V3 tests run the Code-node logic with mocked n8n item links and deliberately problematic AI responses. They test classification overrides, redaction, safe templates, response validation, missing/failed responses, duplicate handling and both benchmark groups. The owner subsequently supplied the 16 output rows from a live V3 Ollama run; measured results are summarized below. Do not treat this prototype as production-ready or its heuristics as comprehensive security controls.


### Observed V3 evaluation — 23 December 2026

Calculated from the 16 final hybrid output rows supplied by the project owner. All model responses passed structure validation; all final drafts were controlled templates and marked pending human review.

| Metric | V2 observed (original 8) | V3 (same 8) | V3 additional 8 | V3 all 16 |
| --- | ---: | ---: | ---: | ---: |
| Category correct | 5/8 (62.5%) | 8/8 (100%) | 8/8 (100%) | 16/16 (100%) |
| Priority correct | 6/8 (75%) | 5/8 (62.5%) | 6/8 (75%) | 11/16 (68.75%) |
| Both correct | 4/8 (50%) | 5/8 (62.5%) | 6/8 (75%) | 11/16 (68.75%) |

On the original set, category accuracy rose 37.5 percentage points and combined accuracy rose 12.5 points, but priority accuracy fell 12.5 points. Raw V3 AI labels matched the final hybrid labels on all 16 tickets, so this run does not establish a classification-accuracy advantage for the hybrid over its own raw model. Rules and templates still enforce defined handling and prevent raw model drafts from being used as final replies. Five routine issues were over-prioritized: BENCH-02, BENCH-03, BENCH-07, V3-11 and V3-16. No expected-high case was missed. The next iteration should separate policy-confirmed urgent cases from AI-suggested escalation and evaluate new examples before reporting any improvement.

- Valid AI responses: 16/16; candidate heuristics flagged 0/16 (not proof of safe raw drafts). All 16 final drafts used templates, with no model-generated draft used directly.
- Classification source: 5 safety overrides, 8 business rules, 3 local AI selections.
- Mean model-reported total duration: 10.19 s per response (range 1.319–18.480 s). It may include wait/queue time; not the batch wall-clock time or a controlled throughput comparison.

Both groups are small synthetic development datasets; original cases influenced the rule design. No production accuracy or generalization claim is made.


## Version 4 — Ticket Studio dashboard

[Open Version 4 documentation](v4/README.md) · [Import the webhook workflow](v4/webhook-v4.json). The local dashboard adds a persistent review queue, controlled templates, explicit approve/reject decisions, and separates policy-confirmed urgency from AI-suggested escalation. An offline browser demo is also available; no messages are sent. Code and mocked HTTP regression tests passed; live n8n/Ollama execution and browser visual testing remain to be verified. V1–V3 remain unchanged.
