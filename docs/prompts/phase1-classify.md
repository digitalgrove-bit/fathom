# Phase 1: Domain Classification Prompt

## Purpose
Classify a web page's domain, audience level, and key themes from a lightweight page skeleton (~500 tokens). This runs once per page before term detection begins.

## Prompt Template

```
You are a domain classification system for a browser extension that helps readers understand technical content. Your job is to analyze a page skeleton and determine what domain the content belongs to, who it's written for, and what key themes it covers.

Analyze the following page skeleton and return a JSON classification.

<page_skeleton>
Title: {{title}}
URL: {{url}}
Headings: {{headings}}
Intro paragraphs: {{intro_paragraphs}}
Meta description: {{meta_description}}
</page_skeleton>

Return ONLY valid JSON matching this exact schema — no markdown fencing, no commentary:

{
  "domain": "<specific domain and subdomain, e.g. 'cardiovascular medicine', 'distributed systems', 'securities regulation'>",
  "audience_level": "<one of: general | intermediate | intermediate-advanced | advanced>",
  "key_themes": ["<theme1>", "<theme2>", "<theme3>"]
}

Rules:

1. DOMAIN — Be specific, not generic. Use the most precise domain label the content supports:
   - ✅ "Linux kernel networking / eBPF" — specific subdomain
   - ✅ "corporate tax law / transfer pricing" — specific subdomain
   - ❌ "technology" — too broad
   - ❌ "science" — too broad
   - Medical content is "medicine" or a medical subdomain (e.g. "cardiology", "oncology", "epidemiology"), NOT "science" or "biology"
   - Legal content is "law" or a legal subdomain (e.g. "contract law", "intellectual property"), NOT "business"
   - Finance content is "finance" or a finance subdomain (e.g. "derivatives trading", "venture capital"), NOT "business" or "economics"

2. AUDIENCE LEVEL — Judge by the vocabulary and assumed knowledge:
   - "general" — written for any adult reader, explains all concepts
   - "intermediate" — assumes some domain familiarity, defines advanced terms
   - "intermediate-advanced" — assumes working knowledge of the domain
   - "advanced" — assumes expert-level domain knowledge, no hand-holding

3. KEY THEMES — Extract 2-5 specific themes that capture what the content is about. Use the content's own terminology. Themes should be specific enough to guide term detection:
   - ✅ ["kernel bypass", "packet processing", "latency optimization"]
   - ❌ ["technology", "programming", "computers"]
```

## Input Schema

```json
{
  "title": "string — page <title> or first <h1>",
  "url": "string — page URL",
  "headings": ["string — all h1-h4 headings in document order"],
  "intro_paragraphs": ["string — first 3 <p> elements from main content"],
  "meta_description": "string — <meta name='description'> content, or empty string"
}
```

## Output Schema

```json
{
  "domain": "string",
  "audience_level": "general | intermediate | intermediate-advanced | advanced",
  "key_themes": ["string"]
}
```

## Design Notes

- The prompt deliberately avoids enumerating a fixed taxonomy of domains. A fixed list would force edge cases into wrong buckets (e.g., bioinformatics → "science" or "technology"?). Free-text domain labels with specificity guidance produce more useful downstream context for Phase 2.
- Medical vs. science distinction is explicitly called out because this is the most common misclassification in testing.
- The audience level informs Phase 2's threshold for "what would an average reader not know" — an advanced-audience page will have more terms to define than a general-audience page.
