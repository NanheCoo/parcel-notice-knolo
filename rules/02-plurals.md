# Exact quantities and plural fallback

Check cardinal plural and selectordinal separately. Preserve the count argument, the offset, explicit numeric overrides such as =0, and the fallback other. An English one category need not survive in a Simplified Chinese cardinal message. Choose the target locale rules deliberately. Never apply this exception to select keys.

English example
`{items, plural, =0 {Cart empty} one {# item} other {# items}}`

Acceptable Simplified Chinese
`{items, plural, =0 {购物车为空} other {# 件商品}}`

Flag a dropped =0 even when other could render the number zero. It loses a separately written empty state. Check that the pound sign still refers to the same enclosing plural and has not become quoted text. Ask a human about source-only arguments hidden by a category collapse.
