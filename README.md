# Twiggy Genie — AI-Native Food Ordering over MCP

Twiggy Genie is a full-stack food delivery platform built for **India AI Open Round 2**, featuring:
1. **Twiggy Commerce API** (`server/src/services/commerce.ts`, `server/src/routes/commerce.ts`): 120 restaurants & 3,000 dishes across 6 cities, distance-based ETA (`prep_minutes + travel_minutes`), closed-restaurant enforcement, per-user carts/orders, and an order-status simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
2. **Twiggy MCP Server** (`server/src/mcp/server.ts`): Remote Streamable HTTP endpoint at `/mcp` with per-user Bearer token auth and 8 typed tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
3. **Genie Web App** (`web/src/App.tsx`): Streaming SSE chat with collapsible MCP tool-call traces, live cart panel, live order tracker (SSE), preference memory, Hinglish support, voice input/output, and shareable group order links.

---

## Quick Start

```bash
npm install && npm --prefix web install
cp .env.example .env
npm run build
npm start
```

- Web App: `http://localhost:3000` (Demo user: `demo@twiggy.in` / `twiggy123`)
- MCP Endpoint: `http://localhost:3000/mcp`
- Development mode (hot reload): `npm run dev`

Set `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` in `.env` to use an external LLM; when unset, Genie uses its built-in deterministic NLU/planner so all tests and evals run offline.

---

## Getting a Test Token (Automated Tests & MCP Clients)

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{
  "token": "<JWT_BEARER_TOKEN>",
  "user": { "id": "usr_...", "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500 }
}
```

Use `Authorization: Bearer <JWT_BEARER_TOKEN>` when connecting from **MCP Inspector**, **Cursor**, or **Claude Desktop** to `http://localhost:3000/mcp` (Streamable HTTP).

---

## Verification & Eval Results (M6)

Run automated unit/integration tests:
```bash
npm test
```
Result: **4/4** test suites passing (`MCP auth & 8 tools`, `diet & allergen guardrails`, `closed restaurant blocking`, `confirmation_id & >₹2,000 high-value ack + simulator + cancel`).

Run end-to-end evals across all **40 sample intents** (`evals/run_evals.ts`):
```bash
npm run eval
```

| Metric | Result |
| --- | --- |
| Intents run | 40 / 40 |
| Task success | 40 / 40 (100.0%) |
| Constraint violations | 0 |
| Avg tool calls / intent | 2.75 |
| Avg latency | 93 ms (p95: 113 ms) |
| Estimated LLM cost (deterministic mode) | $0.000000 |
