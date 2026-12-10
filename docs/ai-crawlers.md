# AI crawlers Crawlsight checks

Crawlsight checks each of these user agents against your robots.txt, using the most specific matching group as [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) describes. Purposes:

- **search**: indexes pages so an AI search product can show and cite them. Blocking these removes you from those answers.
- **user**: fetches a page live because a person asked an assistant about it.
- **training**: collects data to train models. Blocking these does not affect AI search visibility for the products listed here, and Crawlsight does not score them.

| User agent | Operator | Purpose | What it does |
| --- | --- | --- | --- |
| `OAI-SearchBot` | OpenAI | search | Shows your pages in ChatGPT search results |
| `ChatGPT-User` | OpenAI | user | Fetches pages when a ChatGPT user asks |
| `GPTBot` | OpenAI | training | Collects data for training OpenAI models |
| `Claude-SearchBot` | Anthropic | search | Indexes pages for Claude's search results |
| `Claude-User` | Anthropic | user | Fetches pages when a Claude user asks |
| `ClaudeBot` | Anthropic | training | Collects data for training Anthropic models |
| `PerplexityBot` | Perplexity | search | Indexes pages for Perplexity answers |
| `Perplexity-User` | Perplexity | user | Fetches pages when a Perplexity user asks |
| `Googlebot` | Google | search | Google Search, including AI Overviews and AI Mode |
| `Google-Extended` | Google | training | Controls use in Gemini training and grounding |
| `Bingbot` | Microsoft | search | Bing and Copilot answers |
| `Applebot` | Apple | search | Siri and Spotlight suggestions |
| `Applebot-Extended` | Apple | training | Controls use in Apple's AI training |
| `DuckAssistBot` | DuckDuckGo | search | DuckDuckGo AI-assisted answers |
| `Meta-ExternalAgent` | Meta | training | Collects data for Meta AI |
| `Amazonbot` | Amazon | search | Alexa and Amazon answers |
| `CCBot` | Common Crawl | training | Open dataset used by many model builders |
| `Bytespider` | ByteDance | training | Collects data for ByteDance models |

Crawler names and roles change. If you spot one that is out of date, please open an issue or a pull request against `src/robots.ts`.
