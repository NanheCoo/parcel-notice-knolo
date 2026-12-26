# Parcel Notice

**Can a pickup code survive translation and a wire limit?** A local English to Simplified Chinese message checker, a Knolo V5 knowledge image and three replayable queries. Built for Lane 3 of [Knolo #294](https://github.com/HiveForensics-AI/knolo-core/issues/294). The packet format and byte limits are fictional. No notification service is contacted.

## The one-byte difference

Take the same Chinese message with shop names `AB` and `A"`. Both bodies have 24 UTF-16 code units, both use 56 UTF-8 bytes, and both have exactly the same arguments. At a 103-byte cap only the first can go through unchanged. Encoding the second shop name in JSON adds an escape. The serialized packet takes 104 bytes. Use an approved 68-byte short version instead.

A second trap involves the digits themselves. If the shop is named `042716` and the pickup code is also `042716`, swapping their slots preserves the rendered suffix. The checker verifies the origin of the final slot before rendering. It holds the incorrect message even when the digits look right.

| Synthetic case | Limit | Full | Short | Decision |
| --- | ---: | ---: | ---: | --- |
| English at 北门店 | 103 | 76 | | Full |
| Simplified Chinese at 北门店 | 103 | 110 | 74 | Short |
| Exact short boundary | 74 | 110 | 74 | Short |
| One byte less | 73 | 110 | 74 | Hold |
| Code comes from the wrong slot | 103 | | | Hold before encoding |

## Run locally

Use Node.js 22 or later with full ICU. Tested on Node 24. Dependency installation needs npm or a populated local cache. After that, the checks run offline.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm test
node verify.mjs
node parcel.mjs demo/notices.json
```

Expect 30 passing tests including a sweep of 1,020 store and limit pairs. The verifier replays all three bundles through the pinned CLI and compares both outputs with the archived JSON. For each result it follows the returned object ID to the exact bytes in the mounted pack and compares them with the corresponding Markdown rule. It then recomputes the ten fixture decisions.

[Cases](demo/notices.json) · [Expected decisions](demo/results.json) · [Tests](checks.test.mjs) · [Chinese walkthrough](README.zh.md)

## Which rule did the agent see?

| MCP query | Policy | Verify | Cite |
| --- | --- | --- | --- |
| wire budget serialization | [Wire size](rules/06-wire.md) | [verify](evidence/verify.json) | [cite](evidence/cite.json) |
| protected suffix provenance | [Final slot](rules/07-code.md) | [verify](evidence/code/verify.json) | [cite](evidence/code/cite.json) |
| adversarial fixtures coverage | [Coverage](rules/08-fixtures.md) | [verify](evidence/fixtures/verify.json) | [cite](evidence/fixtures/cite.json) |

Each evidence directory also contains the exact query, retrieved card, negative control and exported bundle. The receipts establish which rule was retrieved. The executable fixtures check whether the decisions follow it. Delivery and linguistic correctness require separate review.

[Image](evidence/icu-review.knolo) · [Pin](evidence/pin.json) · [Command log](evidence/commands.json)

```text
sha256      b9259883f2e8c8e1dc98f8cd48377ed8cd9802f643b5262c4ed8cc95885fc359
stateRoot   sha256-d382853be270daf9596e53dc923ace6d5d57228bd94c05f20f91a87322ec0ce6
```

To check one bundle directly from the repository root, use the installed CLI.

```sh
npx --no-install knolo receipt verify evidence/bundle.json --pack evidence/icu-review.knolo
npx --no-install knolo receipt cite evidence/bundle.json --pack evidence/icu-review.knolo
```

For a rebuild, use a disposable copy and run `node proof.mjs` followed by `node verify.mjs`. Rebuilding replaces the evidence with fresh query IDs and timings. The script passes only eight named Markdown cards to CLI 6.2.11, promotes its V4 build with core 6.2.4, applies the read and query policy, pins the image and mounts it for local MCP 0.2.4 over stdio. It exports, verifies and cites each query, plus checking a deliberate miss. Demo catalogs, chats and environment files are outside the build inputs.

## Reuse and limits

* The example wire format is compact `JSON.stringify({topic:'pickup',locale,body})`. Adapt this function to the exact encoder in use before applying the policy to a real service. No device width or carrier limit is assumed.
* Each profile contains a source, a localized primary, and optionally a pre-reviewed short template. Both slots must occur exactly once as plain arguments. A six-digit ASCII code stays a string. No truncation, fuzzy matching or automatic translation is used. Editorial approval of a short version is an input assumption.
* To check a general pair of flat ICU catalogs, run `node audit.mjs demo/en.json demo/zh-Hans.json`. This intentionally flawed sample returns exit 1 with 6 error keys, 3 review keys and 2 passes. Exit 0 means pass, 2 means review only, 3 means unusable input. See [expected output](demo/findings.json). A structural pass says nothing about the meaning of prose. Repeated identical group names require review.
* Use synthetic values only. Reports retain case IDs, localization keys and diagnostic paths. Do not commit real names, messages, addresses or pickup codes.

## Attribution

OpenAI Codex designed, wrote and tested this example and the original rule cards with the entrant's authorization. All examples are synthetic. This contribution is released under [Apache-2.0](LICENSE). Third-party packages retain their own licenses and are installed separately using the lockfile.
