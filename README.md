# Arçelik use case 02, phase 3: AI agent on the price-elasticity dashboard

Ece Yaşar, ECON 449. The phase 2 dashboard (`index.html`) now has an **Ask the data** chat panel (button at the bottom right of every page) and an **Agent & tests** page.

## How it works
- The browser sends the question to a small serverless function, `api/chat.js` (on Vercel).
- The function gives the question and 8 tools to a language model (Google Gemini through its OpenAI-compatible API). The model chooses the tools. The tools (`lib/tools.js`) compute every number from the phase 2 data and models in `lib/agent_data.json`.
- The answer ends with a Sources line. The panel also lists every tool call with its inputs, data columns, weeks and model.
- The API key exists only as an environment variable on the server (`LLM_API_KEY`). It is never in the browser code or in this repository (`.env` is in `.gitignore`).

| Tool | What it does |
|---|---|
| `rank_skus` | filter and sort the SKU list (elasticity, revenue, units, price, index, rival gap, promo share, YoY) |
| `get_sku` | everything about one SKU in one country |
| `what_if_price` | run the demand model for a price change (one SKU, a list, or a filtered group) |
| `rival_gap` | own vs closest rival net price for any filter and period |
| `explain_segment` | a SKU's pricing role and why, or the segment profiles |
| `flags` | ranked phase 1 flags with the model's view |
| `model_performance` | held-out WAPE vs baselines, drivers, errors |
| `dataset_info` | what the data covers and what it does not |

## Files
- `index.html`: the dashboard with the chat panel and test page.
- `api/chat.js`: the serverless endpoint.
- `lib/agent.js`: the agent loop and system prompt.
- `lib/tools.js`: the tools.
- `lib/agent_data.json`: the data the tools read.
- `scripts/build_agent_data.py`: phase 2 CSV + dashboard → `lib/agent_data.json`.
- `scripts/patch_phase3.py` and `scripts/build_site.py`: phase 2 template → `index.html`.
- `tests/test_questions.json`: the 10 test questions with expected answers and the auto-checks.
- `tests/make_expected.py`: computes the expected answers directly from the CSV with pandas.
- `tests/check_tools.js`: checks that the tools return those numbers.
- `server.js`: local test server.

## Run locally
1. Create a `.env` file containing `LLM_API_KEY=...`.
2. Run `node server.js`.
3. Open http://localhost:3000.

No npm packages are needed (Node 18+).

## Deploy (Vercel)
1. Import the repository.
2. Choose framework preset "Other".
3. Add the environment variable `LLM_API_KEY`. Optional variables:
   - `LLM_MODEL`: defaults to a Gemini flash model.
   - `LLM_PROVIDER`: `gemini` (default), `openai` or `anthropic`.
   - `ACCESS_CODE`: requires a code to use the chat.
4. Deploy.

**Spending:** the Gemini key is on the free tier, with no billing account, so it cannot be charged. If billing is ever turned on, a monthly budget must be set in Google Cloud Billing first.
