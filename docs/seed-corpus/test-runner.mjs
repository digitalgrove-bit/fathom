#!/usr/bin/env node
/**
 * Seed corpus test runner for Phase 1 and Phase 2 prompts.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-... node docs/seed-corpus/test-runner.mjs
 *
 * Runs both prompts against all 20 seed corpus pages and reports:
 *   - Phase 1: domain classification accuracy (target: ≥16/20)
 *   - Phase 2: term detection precision (target: >80%)
 */

import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const client = new Anthropic();

// ── Prompt templates ──────────────────────────────────────────────

function buildPhase1Prompt(skeleton) {
  return `You are a domain classification system for a browser extension that helps readers understand technical content. Your job is to analyze a page skeleton and determine what domain the content belongs to, who it's written for, and what key themes it covers.

Analyze the following page skeleton and return a JSON classification.

<page_skeleton>
Title: ${skeleton.title}
URL: ${skeleton.url}
Headings: ${skeleton.headings.join(", ")}
Intro paragraphs: ${skeleton.intro_paragraphs.join("\n\n")}
Meta description: ${skeleton.meta_description}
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

3. KEY THEMES — Extract 2-5 specific themes that capture what the content is about. Use the content's own terminology.`;
}

function buildPhase2Prompt(domainContext, contentChunk, previouslyDefined) {
  return `You are a term detection system for a browser extension that helps non-specialist readers understand technical content. Your job is to find terms in a text chunk that an average reader would NOT know, and provide clear, jargon-free definitions.

AVERAGE READER BASELINE: A non-specialist adult with general tech literacy — uses apps, browses the web, reads news — but has NO domain-specific training. Think: a product manager reading a DevOps blog, or a journalist reading a medical study. If a term requires domain training to understand, flag it.

<domain_context>
Domain: ${domainContext.domain}
Audience level: ${domainContext.audience_level}
Key themes: ${domainContext.key_themes.join(", ")}
</domain_context>

<content_chunk>
${contentChunk}
</content_chunk>

<previously_defined>
${JSON.stringify(previouslyDefined)}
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
        {"text_offset": 0, "paragraph_index": 0}
      ]
    }
  ]
}

DETECTION RULES — what to include:

1. ACRONYMS — Uppercase patterns not in everyday English (e.g., gRPC, CORS, MRI, EBITDA, CRISPR). Include the expansion.
2. TECHNICAL JARGON — Domain-specific vocabulary not used in everyday conversation.
3. NAMED CONCEPTS — Proper-noun references to technical frameworks, theories, or standards.
4. BORROWED TERMS — Common English words used with a specialized meaning in this domain.

EXCLUSION RULES — what to NEVER include:

1. Terms in the previously_defined list.
2. Terms the chunk itself defines.
3. Common tech terms in mainstream usage — "app", "browser", "download", "website", "server" (generic), "database" (generic), "cloud", "WiFi", "Bluetooth".
4. Common English words used with their normal meaning.
5. Proper nouns that are just names — company names, product names unless understanding what the product IS matters for comprehension.

DEFINITION QUALITY RULES:

1. NO JARGON IN DEFINITIONS — readable by the average reader. If you use a technical term in a definition, you have failed.
   - ❌ "A stateless protocol that uses TLS handshakes..."
   - ✅ "A set of rules for how computers send data to each other over the internet, where each request is independent."

2. BRIDGE SENTENCE MUST BE SPECIFIC — reference the SPECIFIC content of this chunk.
   - ❌ "In this article, XDP is discussed in the context of networking."
   - ✅ "In this article, XDP is the technique being used to skip the kernel's normal network processing and handle packets directly at the network card."

3. RESOURCE URLs — 2-3 links per term. Prefer official documentation, well-known tutorial sites, reputable explainer articles.

Return an empty terms array if no terms need defining.`;
}

// ── JSON parsing (strips markdown fencing) ────────────────────────

function parseJsonResponse(text) {
  let cleaned = text.trim();
  // Strip markdown code fences: ```json ... ``` or ``` ... ```
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, "").replace(/\n?```\s*$/, "");
  }
  return JSON.parse(cleaned);
}

// ── Evaluation helpers ────────────────────────────────────────────

function classifyDomain(expected, actual) {
  // Normalize both to lowercase for comparison
  const exp = expected.domain.toLowerCase();
  const act = actual.domain.toLowerCase();

  // Check if the actual domain captures the right top-level category
  // and is reasonably specific (not just "technology" or "science")
  const tooGeneric = ["technology", "science", "business", "law", "medicine", "finance"];
  if (tooGeneric.includes(act)) return { pass: false, reason: `Too generic: "${actual.domain}"` };

  // Category mapping: expected corpus domain → keywords that must appear
  const categoryKeywords = {
    tech: ["software", "computing", "kernel", "web", "cloud", "kubernetes", "container", "oauth", "auth", "wasm", "webassembly", "edge", "networking", "ebpf", "security", "devops", "infrastructure"],
    medical: ["medic", "health", "cardio", "immun", "vaccine", "hematol", "gene therap", "oncol", "gastro", "neuro", "microbiome", "gut"],
    legal: ["law", "legal", "patent", "intellectual property", "contract", "arbitrat", "constitutional", "privacy", "liability", "fourth amendment", "section 230"],
    finance: ["financ", "trading", "derivatives", "options", "capital", "market", "yield", "bond", "defi", "crypto", "spac", "invest"],
    science: ["physics", "quantum", "astro", "geolog", "tectonic", "genet", "ecolog", "biology", "conservation", "gravitational"],
  };

  // Determine the expected category from the test page's domain field
  const pageId = expected._pageId;
  const category = pageId?.split("-")[0];
  const keywords = categoryKeywords[category] || [];

  const matchesCategory = keywords.some((kw) => act.includes(kw));
  if (!matchesCategory) {
    return { pass: false, reason: `"${actual.domain}" doesn't match expected category ${category}` };
  }

  return { pass: true, reason: "OK" };
}

function evaluateTermDetection(expectedTerms, actualTerms) {
  const mustDetect = expectedTerms.filter((t) => t.must_detect);
  const actualTermTexts = actualTerms.map((t) => t.term.toLowerCase());

  let truePositives = 0;
  let misses = [];

  for (const expected of mustDetect) {
    const found = actualTermTexts.some(
      (at) => at.includes(expected.term.toLowerCase()) || expected.term.toLowerCase().includes(at)
    );
    if (found) {
      truePositives++;
    } else {
      misses.push(expected.term);
    }
  }

  // Precision: of the terms returned, how many are actually worth defining?
  // We count a returned term as a false positive if it's a common English word
  // used with its normal meaning or a mainstream tech term.
  const commonTerms = new Set([
    "app", "browser", "download", "website", "server", "database", "cloud",
    "wifi", "bluetooth", "internet", "computer", "software", "program",
    "file", "folder", "email", "password", "click", "link", "page",
  ]);

  let falsePositives = 0;
  for (const term of actualTerms) {
    if (commonTerms.has(term.term.toLowerCase())) {
      falsePositives++;
    }
  }

  const precision = actualTerms.length > 0 ? (actualTerms.length - falsePositives) / actualTerms.length : 1;
  const recall = mustDetect.length > 0 ? truePositives / mustDetect.length : 1;

  return { precision, recall, truePositives, total: mustDetect.length, misses, falsePositives, returnedCount: actualTerms.length };
}

function checkDefinitionQuality(terms) {
  const issues = [];
  for (const term of terms) {
    // Check bridge sentence specificity
    if (term.in_context && /is discussed|is mentioned|is relevant|is related/i.test(term.in_context)) {
      issues.push(`${term.term}: bridge sentence may be too generic`);
    }
    // Check for missing fields
    if (!term.definition) issues.push(`${term.term}: missing definition`);
    if (!term.in_context) issues.push(`${term.term}: missing in_context`);
  }
  return issues;
}

// ── Main ──────────────────────────────────────────────────────────

async function runTest(testPage) {
  const results = { id: testPage.id, phase1: null, phase2: null };

  // Phase 1: Domain classification
  try {
    const p1Response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 500,
      messages: [{ role: "user", content: buildPhase1Prompt(testPage.skeleton) }],
    });
    const p1Text = p1Response.content[0].text.trim();
    const p1Json = parseJsonResponse(p1Text);
    const p1Eval = classifyDomain({ ...testPage.expected_classification, _pageId: testPage.id }, p1Json);
    results.phase1 = { output: p1Json, ...p1Eval };
  } catch (e) {
    results.phase1 = { pass: false, reason: `Error: ${e.message}`, output: null };
  }

  // Phase 2: Term detection (use expected classification as domain context for consistency)
  try {
    const domainCtx = testPage.expected_classification;
    const p2Response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4000,
      messages: [{ role: "user", content: buildPhase2Prompt(domainCtx, testPage.sample_chunk, []) }],
    });
    const p2Text = p2Response.content[0].text.trim();
    const p2Json = parseJsonResponse(p2Text);
    const p2Eval = evaluateTermDetection(testPage.expected_terms, p2Json.terms || []);
    const qualityIssues = checkDefinitionQuality(p2Json.terms || []);
    results.phase2 = { output: p2Json, ...p2Eval, qualityIssues };
  } catch (e) {
    results.phase2 = { pass: false, reason: `Error: ${e.message}`, output: null };
  }

  return results;
}

async function main() {
  const domains = ["tech", "medical", "legal", "finance", "science"];
  const allPages = [];

  for (const domain of domains) {
    const domainDir = join(__dirname, domain);
    const files = readdirSync(domainDir).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      const page = JSON.parse(readFileSync(join(domainDir, file), "utf-8"));
      allPages.push(page);
    }
  }

  console.log(`\n🔬 Testing ${allPages.length} seed corpus pages\n`);
  console.log("=".repeat(70));

  const results = [];
  for (const page of allPages) {
    console.log(`\nTesting: ${page.id} — ${page.description.slice(0, 60)}...`);
    const result = await runTest(page);
    results.push(result);

    // Phase 1 result
    const p1Icon = result.phase1.pass ? "✅" : "❌";
    console.log(`  Phase 1: ${p1Icon} ${result.phase1.reason}`);
    if (result.phase1.output) {
      console.log(`           domain: "${result.phase1.output.domain}"`);
    }

    // Phase 2 result
    if (result.phase2.output) {
      const p = (result.phase2.precision * 100).toFixed(0);
      const r = (result.phase2.recall * 100).toFixed(0);
      const pIcon = result.phase2.precision >= 0.8 ? "✅" : "❌";
      console.log(`  Phase 2: ${pIcon} precision=${p}% recall=${r}% (${result.phase2.truePositives}/${result.phase2.total} must-detect found, ${result.phase2.returnedCount} total returned)`);
      if (result.phase2.misses.length > 0) {
        console.log(`           missed: ${result.phase2.misses.join(", ")}`);
      }
      if (result.phase2.qualityIssues.length > 0) {
        console.log(`           quality: ${result.phase2.qualityIssues.join("; ")}`);
      }
    } else {
      console.log(`  Phase 2: ❌ ${result.phase2.reason}`);
    }
  }

  // Summary
  console.log("\n" + "=".repeat(70));
  console.log("SUMMARY\n");

  const p1Correct = results.filter((r) => r.phase1.pass).length;
  const p1Total = results.length;
  const p1Icon = p1Correct >= 16 ? "✅" : "❌";
  console.log(`Phase 1 Classification: ${p1Icon} ${p1Correct}/${p1Total} correct (target: ≥16/20)`);

  const p2Results = results.filter((r) => r.phase2.output);
  const avgPrecision = p2Results.reduce((sum, r) => sum + r.phase2.precision, 0) / p2Results.length;
  const avgRecall = p2Results.reduce((sum, r) => sum + r.phase2.recall, 0) / p2Results.length;
  const p2Icon = avgPrecision >= 0.8 ? "✅" : "❌";
  console.log(`Phase 2 Precision:      ${p2Icon} ${(avgPrecision * 100).toFixed(1)}% average (target: >80%)`);
  console.log(`Phase 2 Recall:         ${(avgRecall * 100).toFixed(1)}% average (must-detect terms found)`);

  // Per-domain breakdown
  console.log("\nPer-domain breakdown:");
  for (const domain of domains) {
    const domainResults = results.filter((r) => r.id.startsWith(domain));
    const domainP1 = domainResults.filter((r) => r.phase1.pass).length;
    const domainP2 = domainResults.filter((r) => r.phase2.output);
    const domainPrec = domainP2.length > 0
      ? domainP2.reduce((s, r) => s + r.phase2.precision, 0) / domainP2.length
      : 0;
    console.log(`  ${domain.padEnd(10)} P1: ${domainP1}/4  P2 precision: ${(domainPrec * 100).toFixed(0)}%`);
  }

  console.log("\n" + "=".repeat(70));

  // Exit with error code if targets not met
  if (p1Correct < 16 || avgPrecision < 0.8) {
    console.log("\n⚠️  Targets not met. Review prompt templates and iterate.");
    process.exit(1);
  } else {
    console.log("\n✅ All targets met!");
    process.exit(0);
  }
}

main().catch((e) => {
  console.error("Fatal error:", e.message);
  process.exit(1);
});
