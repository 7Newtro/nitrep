# SEMANTIC_TEST_CORPUS.md — Iteration 2

## Corpus
- File: `tests/semantic-corpus.test.ts`
- Runner: `npm run test:corpus`
- Cases: 790 unique data-driven cases (tracked by ID SC-1..SC-790).
- Expected outcomes defined by construction (injected values), not by parser under test.

## Domains covered
Temperature, Humidity, Incident (8 types), Condition/Finding (8), Weather, Third-party (negation), Action (6), Equipment status, Multi-site leakage, Site context, Case variations, Missing context, Multi-paragraph, Invariants (humidity≠temp), Unknown cause, PAC contradiction.

## Test dimensions
Canonical, Indonesian/English, abbreviation, informal, typo (via existing suites), uppercase/lowercase/mixed, single-word, short/long/multi-clause sentence, paragraph, multi-paragraph, random order, missing context, ambiguous/multi-site.

## Fixtures
Expected outputs stored in code (constructed). Failures written to `tests/semantic-corpus-failures.json` (0 failures at last run).

## Defects found and fixed in this iteration
See DEFECT_REGISTER.md (D-006..D-012).