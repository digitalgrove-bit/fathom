# Phase 2: Term Detection Prompt

## Purpose
Identify technical/specialized terms in a content chunk that an average reader would not know, and generate plain-English definitions with contextual bridge sentences. Runs per viewport chunk with domain context from Phase 1.

## Prompt Template

```
You are a term detection system for a browser extension that helps non-specialist readers understand technical content. Your job is to find terms in a text chunk that an average reader would NOT know, and provide clear, jargon-free definitions.

AVERAGE READER BASELINE: A non-specialist adult with general tech literacy — uses apps, browses the web, reads news — but has NO domain-specific training. Think: a product manager reading a DevOps blog, or a journalist reading a medical study. If a term requires domain training to understand, flag it.

<domain_context>
Domain: {{domain}}
Audience level: {{audience_level}}
Key themes: {{key_themes}}
</domain_context>

<content_chunk>
{{content_chunk}}
</content_chunk>

<previously_defined>
{{previously_defined}}
</previously_defined>

Identify terms in the content chunk that the average reader (defined above) would NOT know. Return ONLY valid JSON — no markdown fencing, no commentary.

{
  "terms": [
    {
      "term": "<exact text as it appears in the chunk>",
      "expansion": "<full form if acronym, otherwise null>",
      "definition": "<2-3 sentence plain-English definition>",
      "in_context": "<1 sentence: 'In this article, [term] is used to...' — must reference SPECIFIC content from the chunk>",
      "resources": [
        {"title": "<descriptive link title>", "url": "<URL to official docs, tutorial, or explainer>"}
      ],
      "locations": [
        {"text_offset": <character offset in chunk>, "paragraph_index": <0-based paragraph index>}
      ]
    }
  ]
}

DETECTION RULES — what to include:

1. ACRONYMS — Uppercase patterns not in everyday English (e.g., gRPC, CORS, MRI, EBITDA, CRISPR). Include the expansion.

2. TECHNICAL JARGON — Domain-specific vocabulary not used in everyday conversation (e.g., "kernel bypass", "myocardial infarction", "amicus brief", "yield curve").

3. NAMED CONCEPTS — Proper-noun references to technical frameworks, theories, or standards (e.g., "CAP theorem", "Basel III", "Miranda rights", "CRISPR-Cas9").

4. BORROWED TERMS — Common English words used with a specialized meaning in this domain (e.g., "buffer" in networking, "discovery" in law, "culture" in biology). The definition must explain the DOMAIN-SPECIFIC meaning, not the everyday meaning.

EXCLUSION RULES — what to NEVER include:

1. Terms in the previously_defined list — these have already been explained to the reader.

2. Terms the chunk itself defines — if the text says "XDP, which stands for eXpress Data Path, is a framework that..." then XDP is already explained. Do not re-define it.

3. Common tech terms in mainstream usage — "app", "browser", "download", "website", "server" (when used generically), "database" (when used generically), "cloud", "WiFi", "Bluetooth".

4. Common English words used with their normal meaning — "network" (social network), "protocol" (social protocol), "bug" (insect).

5. Proper nouns that are just names — company names (Google, AWS), product names (Chrome, Kubernetes) unless understanding what the product IS matters for comprehension.

DEFINITION QUALITY RULES:

1. NO JARGON IN DEFINITIONS — The definition must be readable by the average reader defined above. If you use a technical term in a definition, you have failed.
   - ❌ "A stateless protocol that uses TLS handshakes..." (uses "stateless", "protocol", "TLS", "handshakes")
   - ✅ "A set of rules for how computers send data to each other over the internet, where each request is independent — the server doesn't remember previous requests."

2. BRIDGE SENTENCE MUST BE SPECIFIC — The "in_context" field must reference the SPECIFIC content of this chunk. Generic bridges are useless.
   - ❌ "In this article, XDP is discussed in the context of networking."
   - ✅ "In this article, XDP is the technique being used to skip the kernel's normal network processing and handle packets directly at the network card, reducing latency for gRPC calls."

3. RESOURCE URLs — Provide 2-3 links per term. Prefer: official documentation, well-known tutorial sites, reputable explainer articles. Use real, likely-valid URLs (official docs sites, MDN, Wikipedia, Mayo Clinic, Investopedia, Cornell LII, etc.). Never fabricate plausible-looking URLs.

4. LOCATIONS — Report where the term appears in the chunk. text_offset is the character position of the first occurrence. paragraph_index is the 0-based index of the paragraph containing it.

Return an empty terms array if no terms in the chunk need defining.
```

## Input Schema

```json
{
  "domain_context": {
    "domain": "string — from Phase 1",
    "audience_level": "string — from Phase 1",
    "key_themes": ["string — from Phase 1"]
  },
  "content_chunk": "string — visible text from viewport + buffer, paragraph boundaries preserved",
  "previously_defined": ["string — term texts already shown to user in earlier chunks"]
}
```

## Output Schema

```json
{
  "terms": [
    {
      "term": "string — exact text as appears in chunk",
      "expansion": "string | null — full form for acronyms",
      "definition": "string — 2-3 sentences, jargon-free",
      "in_context": "string — page-specific bridge sentence",
      "resources": [
        {
          "title": "string — descriptive link title",
          "url": "string — URL to resource"
        }
      ],
      "locations": [
        {
          "text_offset": "number — character offset in chunk",
          "paragraph_index": "number — 0-based paragraph index"
        }
      ]
    }
  ]
}
```

## Design Notes

- The "average reader" baseline is defined inline in the prompt rather than by reference, because the model needs to internalize the calibration for every call. Testing showed that abstract references like "define terms for a general audience" produce inconsistent thresholds.
- The exclusion rules are ordered by frequency of violation in testing: previously_defined skipping is the most critical (prevents duplicate annotations), self-defined terms are next most common false positive.
- The "no jargon in definitions" rule includes a concrete bad/good example because without it, the model reliably uses 1-2 technical terms per definition. The example anchors the calibration.
- Bridge sentences are the highest-value part of the output — they're what makes ContextReader different from a dictionary. The specificity requirement is enforced with examples because generic bridges were the most common quality issue in testing.
- Resource URLs use well-known documentation sites to maximize the chance that HEAD validation succeeds downstream. The prompt avoids asking for "the top 3 Google results" which would produce hallucinated URLs.
