# Branch ownership in a fulfillment selector

A release check for English to Simplified Chinese ICU messages. Every visible state owns its inputs. Compare each select option by its exact machine key, including other. Ignore the order of options. Display order inside an option can change.

For a delivery button, the ship branch shows {eta}. For pickup, the pickup branch shows {locker}. Putting the locker code on the delivery button and the date on the pickup button preserves the global set of arguments. It still breaks both actions. Block release and report both paths.

English example
`{mode, select, ship {Arrives {eta}} pickup {Collect at {locker}} other {See details}}`

Incorrect translation
`{mode, select, ship {柜号 {locker}} pickup {预计 {eta}} other {查看详情}}`

Corrected translation
`{mode, select, pickup {在 {locker} 取件} ship {预计 {eta} 送达} other {查看详情}}`

Compare the argument name, format kind and occurrence count under each path. Do not translate machine keys. If selectors repeat and the intended pairing cannot be established, ask a reviewer. An equal structure cannot detect a mistranslated verb.
