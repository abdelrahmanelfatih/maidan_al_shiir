# ميدان الشعر — Arabic Poetry Battle
## Implementation Specification for Antigravity

**Document status:** MVP implementation brief  
**Primary experience:** Single-player, human vs AI  
**Current project:** `random_poetry_project`  
**Future scope, explicitly excluded:** Live PvP, matchmaking, chat, rankings between human users

---

## 1. Product vision

Extend the existing Arabic poetry app into **ميدان الشعر**: a single-player poetry battle where a person writes an Arabic بيت in response to a challenge, an AI opponent writes a counter-verse, and an AI literary judge evaluates both contestants using the same disclosed rubric.

The game should work for two kinds of users:
- People who want to improve their Arabic poetry through useful feedback.
- People who want a quick, entertaining poetry challenge.

The experience should feel like a classical Arabic poetry contest with the pace and energy of a modern rap battle. Formal constraints matter, but literary quality matters too.

### Product principles

1. **Preserve existing functionality.** The current random بيت generator must continue to work as it does today.
2. **AI-first accessibility.** A user should be able to play alone at any time; no human opponent is required.
3. **Fair judging.** The player and AI use the same match rules and judging rubric.
4. **Honest uncertainty.** Arabic prosody analysis is difficult. Never claim exact meter detection unless a result is supported by a validated analyzer. Show uncertainty and degrade gracefully.
5. **Learning is part of the game.** Feedback should explain the score and offer a practical improvement suggestion without being condescending.
6. **Small, testable steps.** Inspect the existing code before implementation. Avoid unnecessary rewrites or framework migrations.
7. **Source transparency.** Identify source poems and poets when known; distinguish verified information from unknown or unverified metadata.
8. **No hidden score manipulation.** No secret AI advantage, hidden final-round multiplier, or changing rules after the player submits.

---

## 2. Mandatory first step: inspect the existing project

Before editing any file, Antigravity must inspect the complete project and report:
- Existing file tree and entry points.
- How the random بيت generator chooses verses and displays them.
- How `verses.js` is structured and whether it includes source URLs, poem text, poet metadata, meter, rhyme, or verse type.
- Existing HTML structure, CSS conventions, Arabic RTL layout, and dependencies.
- Whether there is already a backend or whether the app is currently a static client-side app.
- How the app is run locally and what tests, if any, already exist.

The supplied project view shows at least:
- `app.js`
- `index.html`
- `style.css`
- `verses.js`

Treat this as an initial observation, not a complete inventory. Confirm the actual files and contents.

### Preservation requirements

- Do not delete or replace the existing random بيت generator.
- Do not rewrite the project into React, Next.js, or another framework just because it is convenient. Keep the existing stack unless inspection reveals a concrete reason to change it.
- Keep current verse display and verse-type behavior working.
- Prefer adding a clearly separated battle module and new UI sections over refactoring unrelated generator code.
- If the current app is static, introduce the smallest secure backend needed for AI calls. Do not put provider API keys in browser JavaScript.
- Before significant changes, record the existing behavior and add regression checks for the random generator.

---

## 3. MVP scope

### Included

- Existing random بيت generator remains available.
- New **Poetry Battle** mode.
- Two sources of opening challenges:
  1. Curated, structured poetry library.
  2. Existing generator, where source and metadata are sufficiently reliable.
- Three-round human-vs-AI match.
- Player writes one بيت per round.
- AI writes one counter-بيت after each player submission.
- Casual mode with adaptive, educational feedback.
- Ranked-style solo mode with stricter and more consistent constraints. “Ranked” here means a stricter local game mode, not a global online leaderboard.
- Hybrid judging: deterministic checks where reliable, AI evaluation for literary qualities, and explicit confidence reporting.
- Scores, feedback, match result, and optional local battle history.
- Responsive, Arabic-first UI with RTL support.

### Excluded from MVP

- Human-vs-human/PvP play.
- Online matchmaking, chat, friend lists, and global leaderboards.
- Accounts and cross-device profiles unless already present.
- Claims of perfect automatic detection of every Arabic بحر or all legitimate زحافات وعلل.
- A guarantee that originality detection can find every copied verse on the internet.
- Payments, subscriptions, or complex progression systems.

---

## 4. Core gameplay

### 4.1 Start a match

The player selects:
- Mode: `casual` or `ranked`.
- Challenge source: `curated`, `existing_generator`, or `mixed`.
- Optional difficulty: `beginner`, `intermediate`, or `advanced`; casual mode may recommend a level based on recent results.
- Optional hints: on/off in casual mode; off by default in ranked mode.

The server creates a **battle contract** before the player submits anything. It must contain:
- `matchId`
- `mode`
- `roundCount` = 3
- source verse ID and provenance
- meter requirement and verification status
- rhyme policy
- allowed submission format
- difficulty
- scoring rubric version
- any hints permitted
- validation policy version

The contract is immutable for that match. Do not change its meter, rhyme policy, or scoring rules after seeing the player's submission.

### 4.2 Choose the opening verse

Prefer curated library entries with reliable metadata for ranked mode. In casual mode, the existing generator can supply a challenge if the chosen verse has enough information to define a fair contract.

If the source verse's meter is unknown or uncertain:
- Casual mode may use it as a thematic prompt and label the meter as unknown/not enforced.
- Ranked mode must choose another verse with a verified or sufficiently trusted meter annotation.
- Never infer a definitive meter from uncertain metadata and then penalize the player for failing it.

Show the verse, poet/title/source when known, and the assigned constraints. Do not show fabricated attribution.

### 4.3 Player turn

The player submits exactly one بيت. The UI may present two hemistich input fields (`صدر` and `عجز`) for classical mode, but it must also support a single text field if the current project architecture makes that simpler. Preserve the original submitted text.

The verse can:
- Continue the source's theme.
- Disagree with or reinterpret the source.
- Respond with a metaphor, question, rebuttal, or witty turn.
- Introduce a new rhyme.

The player is not required to copy the source's theme or position.

### 4.4 Rhyme policy

The opening verse's rhyme is reference information, not a mandatory rhyme target.

For each match:
- The player's first verse establishes the battle rhyme if a reliable rhyme can be identified.
- The AI must attempt to use the same rhyme for its counter-verse.
- In rounds 2 and 3, both contestants should normally retain the established battle rhyme to keep the exchange coherent.
- In casual mode, if the player's rhyme cannot be reliably identified, allow the round to continue and ask the AI to choose a suitable rhyme. Clearly disclose that rhyme comparison confidence is low.
- In ranked mode, require a recognizable rhyme before accepting the verse as formally valid, unless the rhyme analyzer is uncertain. An uncertain analyzer result must trigger a retry/appeal path, not an automatic penalty.
- A legitimate new rhyme must not be penalized simply because it differs from the source poem.
- Score sound-based rhyme, not just matching final written letters. Do not pretend a basic character comparison is a complete Arabic rhyme analyzer.

### 4.5 AI response

After a valid player submission:
1. Pass the AI the battle contract, source verse and relevant context, prior round history, the player's verse, and the required rhyme.
2. Ask it to write one original بيت that responds to the player's idea.
3. Ask it to follow the same meter requirement and rhyme policy.
4. Run the same formal checks on the AI verse.
5. If the AI response fails a clear, high-confidence formal requirement, allow a limited regeneration attempt (maximum 2 attempts total by default).
6. If the AI still cannot satisfy the constraint, keep the match playable, flag the AI verse as formally uncertain/invalid, and do not quietly give the AI an advantage. In ranked mode, the affected round should be marked `technical_issue` and excluded from the match total or replayed according to a disclosed rule. Prefer replaying the AI response once before using this fallback.

Do not let the AI judge choose the bot's score simply because it generated the bot's verse. The judge evaluates both contestants independently and without contestant identity labels.

### 4.6 Three-round structure

Each match has exactly three rounds:

- **Round 1 — الافتتاح:** Player responds to the source verse; AI counters.
- **Round 2 — الردّ:** Player writes a new verse responding to the AI's previous verse; AI counters.
- **Round 3 — الفصل:** Final response; both contestants are scored under the same rubric. There is no undisclosed final-round multiplier.

Each round stores the player verse, AI verse, formal analysis, literary judging, final score, and feedback. The next round begins only after both verses and scores for the previous round are saved.

### 4.7 Match result

Each valid verse is scored from 0–100. Each contestant's match total is the arithmetic mean of their valid round scores, rounded to one decimal place. This avoids totals changing merely because a round is technically unavailable.

- Higher match mean wins.
- Equal means after rounding produce a draw.
- No hidden tie-breaker.
- An optional sudden-death round may be added later, but is not required for MVP.
- If a round is invalid due to a verified technical problem, replay it. If it cannot be replayed, mark the match incomplete and do not declare a winner.
- A player may abandon a match. Store it as `abandoned`, not as a loss.

In casual mode, allow useful learning feedback even when the verse misses formal requirements. In ranked mode, a clearly invalid submission may be retried before the round is consumed. Show these rules before the first round.

---

## 5. Modes and adaptive difficulty

### 5.1 Casual mode

Goal: accessible, fun, educational.

- Meter constraints may be enabled, but the game must explain them simply.
- Show hints when enabled.
- A low-confidence formal analysis does not result in a confident deduction.
- Meter mistakes reduce the meter score when evidence is adequate, but do not automatically erase literary merit.
- Allow the match to continue if a meter analyzer is unavailable.
- Feedback should include one specific strength and one actionable improvement.
- Difficulty can be recommended from recent results but must not silently change during a match.

### 5.2 Ranked solo mode

Goal: consistent challenge and meaningful personal improvement, without online competitive ranking.

- Use curated verses with sufficiently reliable meter metadata.
- Hide hints during the round; show detailed explanations afterward.
- Enforce the same battle contract for the AI and player.
- High-confidence formal violations may require the player to revise and resubmit before the round is consumed.
- Low-confidence analysis must never cause automatic rejection.
- Log rubric and analyzer versions so results can be compared fairly over time.
- Do not claim these results are comparable across different rubric versions unless normalized and validated.

### 5.3 Difficulty levels

Difficulty controls constraints and prompt complexity; it must not secretly manipulate scoring.

- **Beginner:** common, well-annotated meters; hints; forgiving feedback.
- **Intermediate:** verified meter required when meter is enabled; fewer hints; more emphasis on response quality.
- **Advanced:** challenging themes and less common supported meters; strict formal validation where the analyzer has adequate confidence.

Only offer meters that the installed analyzer can actually assess to an appropriate level. Do not claim support for all classical meters until validated.

---

## 6. Scoring rubric

Every verse receives a score out of 100. Use the same rubric for the player and AI.

| Category | Weight | What it measures |
|---|---:|---|
| Meter — الوزن | 25 | Conformity to assigned بحر and accepted traditional variations |
| Rhyme — القافية | 15 | Phonetic rhyme quality and consistency with the match rhyme |
| Poetic quality — جمال الشعر | 20 | Imagery, eloquence, diction, coherence, emotional/intellectual impact |
| Relevance — الردّ والمعنى | 15 | How meaningfully the verse responds to the prompt/opponent |
| Originality — الأصالة | 15 | Fresh expression and ideas; not merely copying known lines |
| Wit — الحيلة الشعرية | 10 | Clever reversal, metaphor, wordplay, memorable response |
| **Total** | **100** | |

### 6.1 Score calculation

For each category `i`, define:
- `weight_i`: points shown in the table.
- `rating_i`: normalized score from 0 to 1.
- `confidence_i`: analyzer/judge confidence from 0 to 1.

The category points are:

`categoryPoints_i = weight_i * rating_i`

The nominal verse score is:

`verseScore = round(sum(categoryPoints_i), 1)`

Confidence is not a bonus or penalty by itself. Do not multiply a score by confidence, as that would penalize a verse simply because the analyzer is unsure. Instead:
- If a deterministic analysis is high confidence, use it for that category.
- If it is low confidence, ask the AI judge to assess cautiously, mark the category `uncertain`, and avoid strong deductions unsupported by evidence.
- If a category cannot be evaluated at all, mark it `not_scored` and proportionally normalize the remaining category weights to 100. Display that a normalized score was used.
- Do not normalize away a clearly failed category; only normalize categories genuinely unavailable due to technical uncertainty.

For available categories with weights `W_available`, the normalized score is:

`normalizedScore = 100 * sum(categoryPoints_i) / sum(W_available)`

Here, `categoryPoints_i` must be computed as `weight_i * rating_i`; the equivalent weighted average is `100 * sum(weight_i * rating_i) / sum(W_available)`.

Persist both raw category results and the formula/rubric version used.

### 6.2 Scoring guidance

**Meter**
- Use deterministic prosody analysis when available and tested.
- Accept known legitimate زحافات وعلل for the assigned بحر.
- Do not grade by written character count alone.
- A high-confidence violation can reduce the score.
- An uncertain analysis must be labeled uncertain rather than asserted as a definite metrical error.

**Rhyme**
- Compare relevant phonetic endings where supported.
- Consider the established battle rhyme.
- A new rhyme is valid if it establishes the match rhyme; it is not wrong merely for differing from the source.
- If only basic string matching is available, label the result as a heuristic.

**Poetic quality**
- Evaluate coherence, imagery, diction, naturalness, and impact.
- Do not reward archaic vocabulary merely for sounding classical.
- Do not assume obscure wording is automatically eloquent.

**Relevance**
- Round 1: relevance to the source verse or challenge theme.
- Rounds 2–3: relevance to the opponent's immediately preceding verse, while allowing a creative counterpoint.

**Originality**
- Compare against the complete known source poem where available and the local corpus.
- Distinguish conventional vocabulary/common expressions from substantial copying.
- Semantic similarity alone is not proof of copying.
- Do not claim comprehensive internet plagiarism detection unless an actual corpus/service supports it.
- A strong duplicate match may trigger a disclosed originality penalty or retry. Provide a false-positive path.

**Wit**
- Reward a clever response, turn of meaning, unexpected metaphor, or memorable phrasing.
- Do not require humor; a serious verse can still score well if its rhetorical craft is effective.

### 6.3 Integrity and invalid submissions

Do not silently set every category to zero for every invalid input. Use explicit statuses:
- `accepted`
- `needs_revision`
- `uncertain`
- `technical_issue`
- `duplicate_suspected`

Examples:
- Empty input: reject with a clear prompt.
- Non-Arabic or unrelated text: warn and request a poetry submission; allow reasonable Arabic-script variation and mixed punctuation.
- Clearly copied source verse: flag with explanation and ask for a revision in ranked mode.
- Analyzer uncertainty: do not reject.
- AI provider failure: preserve the player's draft and allow retry.
- Excessively long text: reject with a disclosed length limit.

Recommended initial input limits: 2 hemistichs, up to 500 Unicode code points total, with whitespace/punctuation not treated as meaningful poetry characters for the length check. Make the limit configurable.

---

## 7. Hybrid judging architecture

Do not implement judging as one giant prompt. Use a pipeline with separate responsibilities.

### Stage A — Input and text handling

- Preserve original text.
- Create a separate normalized analysis form.
- Normalize Unicode consistently.
- Handle common Arabic letter variants only in the analysis copy when appropriate.
- Preserve hamza/shadda/diacritics in the original.
- Do not remove phonetic information required for prosody.
- Detect empty text, length violations, and obvious duplicate submissions.

### Stage B — Formal analysis service

Expose an interface even if the first implementation is heuristic:

```ts
type AnalysisConfidence = "high" | "medium" | "low" | "unavailable";

interface MeterAnalysis {
  requestedBahr: string | null;
  detectedBahr: string | null;
  status: "pass" | "possible_error" | "fail" | "unknown";
  confidence: AnalysisConfidence;
  explanation: string;
  analyzerVersion: string;
}

interface RhymeAnalysis {
  detectedRhyme: string | null;
  expectedRhyme: string | null;
  status: "pass" | "possible_error" | "fail" | "unknown";
  confidence: AnalysisConfidence;
  explanation: string;
  analyzerVersion: string;
}
```

- Use a validated Arabic prosody library/service if one is available and its license, reliability, and runtime compatibility are acceptable.
- If no dependable analyzer exists, implement a limited heuristic behind this interface and label its confidence honestly.
- Never represent heuristic analysis as a fully validated scansion engine.
- Keep meter/rhyme analyzers replaceable so a better engine can be integrated later.

### Stage C — AI literary judge

Use a separate judge call that receives:
- Both verses with anonymized labels.
- Source verse and relevant previous round context.
- Battle contract and difficulty.
- Formal analyzer outputs, including confidence and caveats.
- Scoring rubric and schema version.

The judge evaluates both verses independently, with no knowledge of which is human-authored. It returns structured JSON validated on the server. The model must not invent source facts, meter findings, or citations.

Suggested response shape:

```json
{
  "rubricVersion": "1.0",
  "verses": [
    {
      "contestant": "A",
      "categories": {
        "meter": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "Brief evidence-based explanation."},
        "rhyme": {"rating": 0.9, "status": "scored", "confidence": "high", "reason": "Brief explanation."},
        "poeticQuality": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "Brief explanation."},
        "relevance": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "Brief explanation."},
        "originality": {"rating": 0.85, "status": "scored", "confidence": "low", "reason": "No definite copying claim."},
        "wit": {"rating": 0.7, "status": "scored", "confidence": "medium", "reason": "Brief explanation."}
      },
      "strength": "One specific strength.",
      "improvementTip": "One actionable improvement."
    }
  ],
  "comparisonSummary": "A short, balanced explanation of the round."
}
```

This is an illustrative schema; implement formal validation and reject malformed responses. Ratings are in `[0,1]`. The server computes final points from ratings and weights; never trust model-generated totals.

### Stage D — Score reconciliation

- For meter/rhyme, deterministic results take precedence only when the analyzer is appropriately validated and confidence is high.
- Otherwise, use cautious AI assessment or mark the category uncertain.
- AI literary ratings provide quality/relevance/originality/wit assessments.
- The judge may not alter the rubric or weights.
- Do not expose hidden chain-of-thought. Store concise, user-facing evidence only.
- The server computes category points, normalization, verse score, round result, and match result.

### Stage E — AI opponent generation

Use a separate prompt and schema from the judge.

The opponent must:
- Produce exactly one بيت.
- Respect the match contract.
- Respond to the opponent's latest verse.
- Attempt the established rhyme.
- Avoid copying the source poem or previous AI output.
- Return only structured output, e.g. the two hemistichs, optional brief intent note for internal diagnostics, and generation metadata.
- Never provide its own score.

Use bounded retries and timeouts. Preserve the player's submission if generation fails.

---

## 8. Data model

Use the existing data format if it can support these fields cleanly. If the current project is static and has no database, begin with JSON data for poems and a small backend persistence layer only where needed. Do not add a full database solely for architecture's sake. PostgreSQL is appropriate if the project already uses it or needs durable multi-user storage.

### 8.1 Poetry source record

```ts
interface PoetryVerse {
  id: string;
  text: string;
  sadr?: string;
  ajuz?: string;
  poet?: string;
  poemTitle?: string;
  sourceUrl?: string;
  sourceText?: string;
  verseType?: "classical" | "free" | "stanza" | "unknown";
  bahr?: string | null;
  bahrStatus: "verified" | "probable" | "unknown";
  rhyme?: string | null;
  rhymeStatus: "verified" | "probable" | "unknown";
  languageVariant?: string;
  tags?: string[];
  provenance: "curated" | "existing_generator" | "user_generated";
  rightsStatus?: "public_domain" | "licensed" | "permission_required" | "unknown";
}
```

Respect copyright and database licensing. Store only text that is public domain, appropriately licensed, or otherwise permitted. Keep source attribution. Do not assume every classical edition or modern annotation is public domain.

### 8.2 Battle match

```ts
interface BattleMatch {
  id: string;
  mode: "casual" | "ranked";
  status: "created" | "in_progress" | "completed" | "abandoned" | "incomplete";
  sourceVerseId: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  roundCount: 3;
  battleContract: {
    requiredBahr: string | null;
    meterEnforced: boolean;
    meterSourceStatus: "verified" | "probable" | "unknown";
    rhymePolicy: "player_establishes";
    hintsEnabled: boolean;
    rubricVersion: string;
    analyzerVersion: string;
    validationPolicyVersion: string;
  };
  currentRound: number;
  createdAt: string;
  completedAt?: string;
  playerMean?: number;
  aiMean?: number;
  winner?: "player" | "ai" | "draw" | null;
}
```

### 8.3 Round

```ts
interface BattleRound {
  id: string;
  matchId: string;
  roundNumber: 1 | 2 | 3;
  playerText: string;
  playerSadr?: string;
  playerAjuz?: string;
  aiText?: string;
  aiSadr?: string;
  aiAjuz?: string;
  establishedRhyme?: string | null;
  playerAnalysis?: object;
  aiAnalysis?: object;
  playerJudging?: object;
  aiJudging?: object;
  playerScore?: number;
  aiScore?: number;
  status: "awaiting_player" | "evaluating" | "completed" | "needs_revision" | "technical_issue";
  createdAt: string;
  completedAt?: string;
}
```

Use concrete typed interfaces in implementation; do not leave production data as arbitrary `object` once schemas are defined.

### 8.4 Optional battle history

For MVP, history may be local to the device if there are no accounts. Clearly disclose that clearing browser storage may erase it. Do not store secrets or provider API keys in local storage.

---

## 9. API contracts

If the current app has no backend, add a minimal server-side API for AI generation and judging. Exact route names may be adapted to the existing project, but maintain these responsibilities.

### `GET /api/poetry/challenge`

Query:
- `source=curated|existing_generator|mixed`
- `mode=casual|ranked`
- `difficulty=beginner|intermediate|advanced`

Response:

```json
{
  "verse": {
    "id": "verse-id",
    "text": "Source verse text",
    "poet": "Known poet or null",
    "poemTitle": "Known title or null",
    "sourceUrl": null,
    "bahr": "Known meter or null",
    "bahrStatus": "verified",
    "rhyme": null,
    "rhymeStatus": "unknown"
  }
}
```

Do not use the literal placeholder data above in production. Return actual source records.

### `POST /api/battles`

Request:

```json
{
  "mode": "casual",
  "source": "mixed",
  "difficulty": "beginner",
  "hintsEnabled": true
}
```

Response:

```json
{
  "matchId": "server-generated-id",
  "status": "in_progress",
  "currentRound": 1,
  "roundCount": 3,
  "contract": {
    "requiredBahr": null,
    "meterEnforced": false,
    "rhymePolicy": "player_establishes",
    "hintsEnabled": true,
    "rubricVersion": "1.0"
  },
  "sourceVerse": {}
}
```

### `POST /api/battles/:matchId/rounds/:roundNumber/player-verse`

Request:

```json
{
  "text": "Player's verse",
  "sadr": "Optional first hemistich",
  "ajuz": "Optional second hemistich"
}
```

Server behavior:
1. Verify match exists, is in progress, and round number is current.
2. Validate input and apply mode-specific rules.
3. Preserve original text.
4. Run formal analysis and duplicate checks.
5. Return `needs_revision` only for clear, high-confidence validation failures.
6. Generate AI response with bounded retries.
7. Judge both verses using the same rubric.
8. Compute scores server-side and persist the complete round.
9. Advance the match state only after successful persistence.

Response on completion:

```json
{
  "roundNumber": 1,
  "status": "completed",
  "player": {
    "text": "Player's verse",
    "score": 78.5,
    "categories": {},
    "strength": "Specific strength",
    "improvementTip": "Actionable tip"
  },
  "ai": {
    "text": "AI response",
    "score": 75.0,
    "categories": {}
  },
  "roundWinner": "player",
  "nextRound": 2
}
```

The empty category objects are schema placeholders, not a production response format. Return the complete category records in the implementation.

### `GET /api/battles/:matchId`

Returns current match status, contract, source verse, completed rounds, scores, and whether a round is ready to begin. Never expose API keys or internal provider credentials.

### `POST /api/battles/:matchId/abandon`

Marks an in-progress match as abandoned. It must not count as a completed loss.

### API error format

Use a consistent format:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Please revise your verse and try again.",
    "retryable": false,
    "details": {}
  }
}
```

Suggested codes: `MATCH_NOT_FOUND`, `MATCH_NOT_ACTIVE`, `ROUND_OUT_OF_ORDER`, `VALIDATION_FAILED`, `ANALYSIS_UNCERTAIN`, `AI_PROVIDER_UNAVAILABLE`, `AI_OUTPUT_INVALID`, `RATE_LIMITED`, `INTERNAL_ERROR`.

Do not return raw stack traces, provider credentials, or private prompt configuration to the browser.

### Idempotency and concurrency

- Prevent duplicate submissions from creating multiple AI responses or scoring the same round twice.
- Use a submission/request ID or idempotency key.
- Lock or atomically update the current round while processing.
- If the browser retries after a timeout, return the existing result when available.
- Use server-side rate limits and request timeouts.

---

## 10. Frontend requirements

### 10.1 Preserve the current app

Keep the existing random generator visible and functional. Add a clear navigation or mode switch, such as:
- `مولّد الأبيات`
- `ميدان الشعر`

Do not make the user enter battle mode just to use the generator.

### 10.2 Visual direction

Build on the current app's restrained paper-and-ink appearance:
- Paper background, dark ink, muted secondary text, and the existing accent color.
- Arabic-first typography and RTL layout.
- Clear separation between source verse, player composition, AI response, and judging.
- Avoid cluttering the writing screen with every scoring detail before submission.
- Make the experience usable on desktop and mobile.
- Respect keyboard navigation and visible focus states.
- Do not rely on color alone to indicate pass/fail/uncertain.

### 10.3 Battle screen states

Implement explicit states:
1. Mode selection.
2. Loading challenge.
3. Ready for player verse.
4. Validation feedback / revision requested.
5. AI is composing.
6. Judging in progress.
7. Round verdict.
8. Next round.
9. Final result.
10. Recoverable error / retry.
11. Abandoned or incomplete match.

Never clear the player's draft just because an API call fails. Disable duplicate submission while a request is in progress, but allow recovery after a timeout.

### 10.4 Arabic text handling

- Set `dir="rtl"` for Arabic text and suitable RTL containers.
- Use `lang="ar"` where appropriate.
- Preserve punctuation and diacritics in display text.
- Ensure the input cursor and two-hemistich layout behave correctly in RTL.
- Keep analysis normalization separate from displayed text.
- Avoid assuming every Arabic user will type full tashkeel.

### 10.5 Result screen

Show:
- Both verses.
- Player and AI total scores.
- Category-by-category comparison.
- Winner, draw, or incomplete status.
- Short explanation of the decisive differences.
- One specific strength and one actionable improvement for the player.
- Meter/rhyme confidence indicators.
- Option to continue to the next round or return to the generator after the match.

---

## 11. Security, reliability, and cost controls

- All AI provider calls must occur server-side.
- Load provider keys from environment variables; include a `.env.example` with placeholders only.
- Never commit real secrets.
- Validate all incoming payloads server-side.
- Bound input length and AI output length.
- Use provider timeouts, bounded retries, and graceful failure states.
- Avoid unbounded AI calls during repeated regeneration.
- Cache reusable source metadata, not user-specific evaluation results in a way that leaks data.
- Keep provider model and prompt versions configurable.
- Log errors and latency without logging secrets or unnecessary personal data.
- Add basic rate limiting to battle creation and submission endpoints.
- Do not require login for MVP unless the existing app already has accounts.
- If match history is local, explain its storage limitations.
- Escape user-submitted content before rendering it as HTML. Render verses as text, not executable markup.

---

## 12. Test strategy

Testing is required before declaring each phase complete. Add tests in the project's existing framework if present; otherwise choose the smallest compatible setup.

### 12.1 Regression tests

- Existing random بيت generator still loads and selects verses.
- Existing verse type branches still display correctly.
- Existing source links/attribution continue to work.
- Existing page layout remains usable.
- No battle code runs when the user is only using the old generator.

### 12.2 Unit tests

- Arabic text normalization preserves the original input.
- Empty and overlong submissions are rejected.
- Valid two-hemistich and single-field submissions are handled.
- Battle contract is immutable after match creation.
- Match state prevents out-of-order submissions.
- Score formula produces the expected weighted result.
- Missing categories are normalized correctly and visibly marked.
- Confidence values do not directly multiply or reduce scores.
- Match mean, rounding, tie, and winner calculation are deterministic.
- Duplicate submission IDs do not produce duplicate rounds.
- Meter/rhyme `unknown` results do not become confident failures.

### 12.3 Formal-analysis tests

Create a labeled corpus reviewed by Arabic poetry expertise, including:
- Verified examples from the meters actually supported.
- Known correct variations.
- Clear meter violations.
- Ambiguous or insufficiently vowelized examples.
- Different rhyme endings.
- Cases where spelling similarity does not equal phonetic rhyme.
- Examples where normalization could remove important information.

Report precision, recall, and uncertainty behavior for each supported meter/rhyme feature. Do not claim all-meter support from a small test set.

### 12.4 AI evaluation tests

- Judge receives anonymized contestant labels.
- The same rubric and constraints are applied to both verses.
- Model output is validated against a schema.
- Invalid JSON triggers a bounded retry and then a safe error.
- The judge cannot set final scores or change category weights.
- AI response must be a single بيت and must attempt the requested rhyme/meter.
- AI response should address the previous verse, not just the original prompt.
- Provider failure preserves the player's submission.
- Copying checks do not treat semantic similarity alone as conclusive plagiarism.
- Repeated identical inputs should not cause wildly different scores without an explainable reason; measure variance across a test sample.

### 12.5 Integration and UI tests

- Start a casual match and complete all three rounds.
- Start a ranked match with a verified-meter source.
- Reject a clearly invalid ranked submission with actionable feedback.
- Continue a casual match when meter confidence is low.
- Simulate AI timeout and recover without losing the player's draft.
- Simulate malformed AI output and verify bounded retry behavior.
- Verify a technical issue does not silently count as an AI win.
- Verify match result and history persist as designed.
- Verify Arabic RTL layout at desktop and mobile widths.
- Verify keyboard navigation, focus visibility, and readable status messages.

### 12.6 Human review

Before advertising the judge as reliable, ask competent Arabic readers/poets to review a varied sample. Compare human judgments with the model's scores. Treat disagreement as expected data for calibration, not as proof that either side is always correct.

---

## 13. Acceptance criteria

The MVP is accepted only when all applicable items below pass.

### Existing app preservation
- [ ] The original random بيت generator still works.
- [ ] Existing verse types and display behavior remain intact.
- [ ] No unrelated framework migration or destructive rewrite occurred.
- [ ] Regression tests cover the existing generator.

### Gameplay
- [ ] A user can start a match from the curated library or existing generator.
- [ ] The battle contract is displayed before submission and remains unchanged.
- [ ] A complete match has exactly three rounds.
- [ ] The player submits one بيت per round.
- [ ] The AI responds after each player submission.
- [ ] The AI attempts the same assigned meter and established battle rhyme.
- [ ] Round and match winners are computed by deterministic server-side rules.
- [ ] Draw, abandon, and technical failure states are handled.

### Judging
- [ ] Both contestants use the same rubric and weights.
- [ ] The six scoring categories total 100 points.
- [ ] The server computes final scores rather than trusting AI-generated totals.
- [ ] Meter and rhyme analysis include confidence and analyzer version.
- [ ] Low-confidence analysis is never presented as certain.
- [ ] Literary feedback includes specific evidence and a practical improvement tip.
- [ ] Copying detection distinguishes suspicious text overlap from semantic similarity.
- [ ] The UI discloses when scores are normalized because a category could not be evaluated.

### Reliability and security
- [ ] Provider API keys are not exposed in browser code.
- [ ] Request validation, timeouts, bounded retries, and rate limiting exist.
- [ ] A failed request does not erase the player's draft.
- [ ] Duplicate requests cannot score the same round twice.
- [ ] Errors do not expose stack traces or secrets.
- [ ] AI failure never silently awards the match to the bot.

### Experience
- [ ] Arabic text displays and edits correctly in RTL.
- [ ] Casual mode remains playable when formal analysis is uncertain.
- [ ] Ranked mode uses only sufficiently reliable source metadata.
- [ ] The final screen shows scores, feedback, and a clear outcome.
- [ ] The user can return to the original generator.

---

## 14. Phased implementation instructions for Antigravity

### Phase 0 — Inspect and plan
1. Inspect the repository and explain the current architecture.
2. Identify exactly how `app.js`, `index.html`, `style.css`, and `verses.js` work, plus any other files.
3. Identify the current verse data shape and generator behavior.
4. Propose the smallest architecture that securely supports AI calls.
5. List files to add/change and any dependency changes before applying them.
6. Add or document regression checks for the existing generator.

**Exit condition:** A concise plan exists and no existing feature has been changed or removed.

### Phase 1 — Data and battle state
1. Add typed/validated source-verse metadata without breaking existing `verses.js` consumers.
2. Add curated challenge selection and generator-backed challenge selection.
3. Implement battle contract creation and immutable match rules.
4. Implement three-round state transitions and persistence appropriate to the project.
5. Add unit tests for state transitions and generator compatibility.

**Exit condition:** A match can be created and progressed through three simulated rounds without AI integration.

### Phase 2 — Formal analysis interface
1. Implement the meter/rhyme analyzer interface.
2. Integrate a validated library if feasible; otherwise begin with clearly labeled limited heuristics.
3. Add confidence and `unknown` states.
4. Build a small, labeled test corpus for supported features.
5. Ensure low-confidence outcomes never cause automatic failure.

**Exit condition:** Formal checks are replaceable, tested, and honest about limitations.

### Phase 3 — AI opponent and judge
1. Add secure server-side provider configuration.
2. Implement structured AI opponent generation with bounded retries.
3. Implement the anonymized AI judging request and schema validation.
4. Calculate scores on the server using the fixed rubric.
5. Add timeout/provider-failure handling and idempotent submission processing.
6. Test the same scoring rules on player and AI verses.

**Exit condition:** A complete three-round match works through API calls, including recoverable failures.

### Phase 4 — User interface
1. Add a battle mode without removing the generator.
2. Implement mode/difficulty selection, challenge display, RTL verse editor, and explicit loading/error states.
3. Add round verdicts, category scores, confidence labels, final result, and history if included.
4. Match the existing paper-and-ink visual style.
5. Test mobile/desktop layouts and keyboard interaction.

**Exit condition:** A user can complete and understand a full match in the UI.

### Phase 5 — Calibration and polish
1. Run the full test suite and fix regressions.
2. Evaluate a sample of matches with competent Arabic reviewers.
3. Adjust prompts and rubric instructions based on systematic issues.
4. Document which meters are supported and how confident their analysis is.
5. Verify all acceptance criteria.
6. Provide a summary of files changed, setup instructions, environment variables, tests run, known limitations, and suggested next steps.

**Exit condition:** The feature is usable, tested, secure enough for the intended MVP, and clear about judging limitations.

---

## 15. Implementation rules Antigravity must follow

- Inspect before editing; do not assume the project structure.
- Preserve the current random بيت generator and its data compatibility.
- Keep AI generation and judging separate.
- Keep final scoring logic on the server.
- Use schema-validated structured AI outputs.
- Do not invent poetry attribution, meter, rhyme, or source URLs.
- Do not claim exact Arabic prosody detection without validated evidence.
- Keep uncertainty visible and recoverable.
- Keep AI retries bounded.
- Do not introduce PvP or unrelated features in this task.
- Do not add unnecessary dependencies or migrate frameworks without justification.
- Implement one phase at a time, run tests, and summarize results before proceeding to the next phase.
- If a requirement cannot be implemented reliably with the existing project, explain the limitation and implement a safe interface/fallback rather than pretending it works.

---

## 16. Definition of success

A successful first release lets someone open the existing app, choose **ميدان الشعر**, receive a properly attributed challenge, write a بيت, face an AI response, and receive a fair and understandable verdict. They can finish three rounds, learn something about their poetry, and return to the original random generator without losing any existing functionality.

The product should be entertaining even when the analyzer is uncertain, and educational even when the player loses. Trustworthy limits are better than false precision.
