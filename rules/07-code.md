# Parcel Notice | Protected suffix and field provenance

Use plain text with exactly one {store} and one {code}. The last parsed item must be the code argument. A literal space, ASCII colon or Chinese colon must immediately precede it. Reject styles, repeated arguments, punctuation after the code, and a code joined to another word. Preserve the code as six ASCII digits in a string. Reject any other character, including a trailing line feed. Never parse it as an integer.

If the store is `North 042716` and the code is `042716`, dropping the code field can leave text that still ends in the right digits. Check the originating argument and the complete rendered suffix. A substring match cannot identify the source field.

For an oversized message, select only a shorter template already approved by a human for the same locale. For example, `{store} 取件码 {code}` takes 77 bytes with the sample values on card 06. Render it from the original inputs. Repeat the field and size checks before release. Never truncate the body, code or serialized bytes. If no approved version passes, withhold delivery.
