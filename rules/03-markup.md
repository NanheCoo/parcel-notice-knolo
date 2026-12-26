# Formatting boundaries and interactive text

Parse ICU syntax with rich text enabled. Count arguments inside each tag separately from the plain text. For example, `Pay <b>{total, number}</b> to {name}` can become `向{name}支付<b>{total, number}</b>`. A version that highlights the recipient instead changes which value is emphasized.

Compare nesting and repeated tag counts, with special attention to links. Moving a reference outside its link can leave a valid message with a broken action. Do not infer semantic correctness from balanced tags. Read the rendered text and check the clickable region when the element contains only words.
