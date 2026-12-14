# Code0 development log

**Pending user action · 0 of 5 activities recorded.** These are proposed exercises. No Code0 prompt, response, implementation or outcome has been recorded. OpenAI Codex work is separate.

## Setup and evidence

Install [CodeZero by Frigga](https://marketplace.visualstudio.com/items?itemName=frigga.code0) in the intended VS Code profile. Search Extensions for `@id:frigga.code0` or run `code --install-extension frigga.code0`. Open the project, configure an approved provider in CodeZero and verify the extension and provider shown in the session. Keep secrets, private configuration, request headers and database contents out of prompts.

For each activity, save the real prompt and response, review the proposed change, and test your implementation. Include the date, provider, file paths, commit or sanitized evidence link and actual results. Record rejected recommendations honestly. Only change a status after the work and verification are complete.

## 1. Application architecture and code review

**Pending user action**

- Development problem to investigate — A dashboard refresh crosses several modules. Identify who owns each step and where a stale response could come from.
- Suggested prompt, still unused
  > Trace one scheduled check from server/engine.js through MongoDB, the Socket.IO room and src/main.jsx. List the functions in order. Recommend one small improvement and a regression test without changing the public API.
- Suggested verification — Compare the trace with the source and run the scheduler and socket tests.

| Evidence | Your record |
| --- | --- |
| Date, extension version and provider | |
| Actual development problem | |
| Exact prompt given to Code0 | |
| Code0 suggestion | |
| My independent modifications and reasoning | |
| How I verified the implementation, including commands and observed results | |
| Final outcome and evidence link | |

## 2. React dashboard improvement

**Pending user action**

- Development problem to investigate — A historical healthy measurement can remain visible after checks stop.
- Suggested prompt, still unused
  > Review src/endpoints.jsx and src/charts.jsx. Propose an accessible overdue indicator based on interval and lastChecked. Keep paused, pending and stale states distinct. Include React Testing Library cases.
- Suggested verification — Check desktop and mobile at the time boundary and run npm test -- tests/ui.test.jsx.

| Evidence | Your record |
| --- | --- |
| Date, extension version and provider | |
| Actual development problem | |
| Exact prompt given to Code0 | |
| Code0 suggestion | |
| My independent modifications and reasoning | |
| How I verified the implementation, including commands and observed results | |
| Final outcome and evidence link | |

## 3. Express API validation

**Pending user action**

- Development problem to investigate — Endpoint configuration errors should explain the invalid field without echoing sensitive input.
- Suggested prompt, still unused
  > Review POST and PUT validation in server/endpoints.js. Suggest safe field-level feedback for malformed expected codes while keeping existing clients compatible. Include a negative Supertest case.
- Suggested verification — Exercise valid and invalid bodies, inspect redaction and run npm test -- tests/api.test.js.

| Evidence | Your record |
| --- | --- |
| Date, extension version and provider | |
| Actual development problem | |
| Exact prompt given to Code0 | |
| Code0 suggestion | |
| My independent modifications and reasoning | |
| How I verified the implementation, including commands and observed results | |
| Final outcome and evidence link | |

## 4. MongoDB integration and query optimization

**Pending user action**

- Development problem to investigate — The dashboard recomputes multiple aggregates when a socket update arrives.
- Suggested prompt, still unused
  > Compare the inventory lookup with the 30-day analytics pipeline and indexes in server/models.js. Propose an explain-based measurement using generated test records. Identify one optimization that preserves the uptime calculation.
- Suggested verification — Record the dataset size, examined documents and before/after results. Verify empty windows and separate owners.

| Evidence | Your record |
| --- | --- |
| Date, extension version and provider | |
| Actual development problem | |
| Exact prompt given to Code0 | |
| Code0 suggestion | |
| My independent modifications and reasoning | |
| How I verified the implementation, including commands and observed results | |
| Final outcome and evidence link | |

## 5. Monitoring engine debugging and tests

**Pending user action**

- Development problem to investigate — A failure during recovery should restart the recovery streak without creating another incident.
- Suggested prompt, still unused
  > Trace fail, fail, fail, pass, pass, fail, pass, pass, pass in server/engine.js. Compare with the existing tests. Suggest a missing boundary test for a paused or reclaimed endpoint and explain the expected writes.
- Suggested verification — Run npm test -- tests/engine.test.js and the relevant API scenario alone. Check the incident ID, state and result count.

| Evidence | Your record |
| --- | --- |
| Date, extension version and provider | |
| Actual development problem | |
| Exact prompt given to Code0 | |
| Code0 suggestion | |
| My independent modifications and reasoning | |
| How I verified the implementation, including commands and observed results | |
| Final outcome and evidence link | |
