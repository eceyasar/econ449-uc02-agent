# Arçelik use case 02, phase 3: AI agent on the price-elasticity dashboard

Ece Yaşar, ECON 449.

**Live dashboard:** https://econ449-uc02-agent.vercel.app (no login). The **Ask the data** button at the bottom right opens the chat panel. The **Agent & tests** page lists the tools and runs the 10 test questions.

## How it works
1. The browser sends the question to a small serverless function, `api/chat.js`, running on Vercel.
2. The function gives the question and 8 tools to a language model, Claude Sonnet 5.5, through the Anthropic API.
3. The model only decides which tools to call. The tools (`tools.js`) compute every number from the phase 2 data and models in `agent_data.json`. There are up to 6 rounds of tool calls.
4. Each answer ends with a Sources line. The panel also lists every tool call with its inputs, the data columns, the weeks and the model used.
5. Questions outside the data are refused. The tools reject unknown countries, brands and categories, and `dataset_info` says what the data does not cover.

**API key and spending:** the API key is only stored as an environment variable on Vercel (`LLM_API_KEY`). It is never in the browser code or in this repository. The Anthropic account has 5 USD of prepaid credit, auto-reload is off and the monthly limit is set, so spending cannot go past that.

**Other model providers:** `agent.js` also works with Google Gemini or OpenAI through their OpenAI-compatible API. Choose one with `LLM_PROVIDER=gemini` or `LLM_PROVIDER=openai`. Gemini was tried first, but its free tier returned "503 high demand" for every model on 30 Dec 2026, so the live site uses Claude.

## Tools
| Tool | What it does | Same as dashboard page |
|---|---|---|
| `rank_skus` | Filters and sorts the SKU list by elasticity, revenue, units, price, price index, rival gap, promo share or year-on-year change. | SKU explorer |
| `get_sku` | Gives everything about one SKU in one country. | SKU detail |
| `what_if_price` | Runs the phase 2 demand model for a price change: units = units now × (new price / current price)^elasticity. | What-if box |
| `rival_gap` | Compares our net price with the closest rival's net price for any filter and period. | Brand ladder |
| `explain_segment` | Gives a SKU's pricing role and why, as distances to the K-means segment centres. | Segments |
| `flags` | Lists the ranked phase 1 flags (F1 to F4) with the model's view. | Flags |
| `model_performance` | Gives held-out WAPE against the baselines, the main drivers and where the model gets things wrong. | Demand model |
| `dataset_info` | Says what the data covers and what it does not. | Data & method |

## Files
| File | What it is |
|---|---|
| `index.html` | The dashboard, with the chat panel and the test page. |
| `api/chat.js` | The serverless endpoint. |
| `agent.js` | The agent loop and system prompt. |
| `tools.js` | The tools. |
| `agent_data.json` | The phase 2 data and model results the tools read. |
| `build_agent_data.py` | Builds `agent_data.json` from the phase 2 CSV and dashboard. |
| `patch_phase3.py`, `build_site.py` | Build `index.html` from the phase 2 template. |
| `test_questions.json` | The 10 test questions, the expected answers and the auto-checks. |
| `make_expected.py`, `expected_values.json` | Compute the expected answers directly from the CSV with pandas, separately from the tools. |
| `check_tools.js` | Checks that the tools return the expected numbers. Run it with `node check_tools.js`. |
| `server.js` | A local test server. Put `LLM_API_KEY=...` in a `.env` file, run `node server.js` and open http://localhost:3000. Node 18 or newer is needed; no npm packages. |
