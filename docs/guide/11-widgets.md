## 11. Widgets

| Widget | Usage |
| --- | --- |
| `Label(ui, text, variant)` | Plain-text heading or paragraph. Variants: `'title' \| 'subtitle' \| 'body' \| 'caption'`. Wraps to width. Never interprets HTML. |
| `StrengthMeter(ui)` | `meter.update(secret)` after each password change. Four animated segments plus a caption. Uses `estimateStrength()`, which reads character classes without creating strings. |
| `Toast(ui)` | `toast.show(message, 'info' \| 'success' \| 'error', ms = 4000)`. Bottom-centre, also announced to screen readers. |
| `PrivacyScreen(ui, message?)` | Covers the app when the window loses focus or the tab is hidden; renders synchronously so OS app switchers capture the cover. `privacy.enabled = false` to pause. |

**Label variants**

<img src="images/widgets/labels.png" width="562" alt="The four Label variants: title, subtitle, body and caption">

**StrengthMeter**, from too weak to strong

<img src="images/widgets/strength.png" width="562" alt="Four passwords with strength meters reading Too weak, Weak, Good and Strong">

**Toast** kinds: info, success and error

<img src="images/widgets/toast.png" width="986" alt="Three toasts: Draft saved, Account created, and Could not send. Try again.">

**PrivacyScreen**

<img src="images/widgets/privacy.png" width="744" alt="A card payment form, and the same form covered by the privacy screen with a lock icon">
