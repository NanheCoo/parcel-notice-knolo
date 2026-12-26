# Parcel Notice | Wire budget after serialization

This fictional pickup service budgets the entire compact JSON message in UTF-8 bytes. Render the ICU template with the actual field values first. Measure Buffer.byteLength(JSON.stringify({topic:'pickup',locale,body}), 'utf8') with locale en or zh-Hans. The budget includes keys, separators, the locale, and JSON escaping of quotes and newlines. Equality passes the size check. A single byte over fails.

Try a store written as the JSON string `"星\"桥\n东"` and the text code `042716`. The store contains one double quote and one line feed. The two templates below have the same ICU arguments.

- en `Collect at {store}. Code: {code}` uses 80 bytes on the wire.
- zh-Hans `您的包裹已送达{store}，请凭此取件码领取 {code}` uses 115 bytes on the wire.

At an illustrative 110-byte cap the second message fails. Its JSON string has only 77 UTF-16 code units and its body alone takes 66 UTF-8 bytes. Both shortcuts would let it through. Clipping five ASCII digits off the body would lose most of the pickup code. Never clip a message to fit. These numbers describe this example only.
