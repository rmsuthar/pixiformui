## 35. Exams and quizzes

`mountExam()` from `pixiformui/exam` (about 4 KB, sharing the core) turns a list of questions into a timed exam: one
question per screen, built on [multi-step forms](#34-multi-step-forms).

```ts
import { mountExam } from 'pixiformui/exam';

const exam = await mountExam(host, {
  title: 'Unit 3 quiz',
  action: '/api/answers', session: '/api/session', // or onSubmit; encryption and the rest work as usual
}, {
  endsAt: deadlineFromYourServer,  // or timeLimit: 20 * 60 (seconds)
  shuffleQuestions: true,
  shuffleOptions: true,
  questions: [
    { id: 'q1', text: 'Which planet is the largest?', options: ['Earth', 'Jupiter', 'Mars'] }, // values a, b, c
    { id: 'q2', text: 'Pick the gas giants', options: [{ value: 'jup', label: 'Jupiter' }, { value: 'mar', label: 'Mars' }] },
    { id: 'q3', text: 'In one sentence: why do we have seasons?', answer: 'long' },
  ],
  onFocusLost: (count) => console.log('left the page', count),
});
```

| What people see | Details |
| --- | --- |
| **Timer** | "Time left 12:34", red in the last minute, announced to screen readers at 5 and 1 minutes. At zero the answers are submitted as they are, and the form locks. |
| **Question navigator** | Numbered squares: answered (filled), current (ring), marked for review (amber). Click, or arrow keys and Enter. |
| **Mark for review** | A checkbox per question; shown in the navigator and listed in the report. |
| **Finishing early** | With unanswered questions, the first press of "Finish exam" warns; the second submits. |
| **No going back** | `allowBack: false` hides Back and the navigator. |

**What your server receives:** every answer by question `id` (a choice's value, or the text), plus `examReport`, a
JSON string: `{ timeTakenMs, focusLost, marked: ['q2'], timedOut }`. Unanswered questions are `null`.

**Keep it fair:**
- **Score on the server.** Never send the correct answers to the browser. Option values don't change when options are
  shuffled, so scoring stays simple.
- **Enforce the deadline on the server.** Pass `endsAt` from your server, so a reload doesn't restart the clock, and
  reject late submissions there.
- **Questions aren't in the page's HTML.** They're drawn on the canvas, so they can't be scraped from the source or
  copied as text. Screen readers still receive them through the accessibility outline, and screenshots are always
  possible, so treat this as friction, not proof against cheating.
- **Focus loss is a signal, not proof.** `focusLost` counts the times the window lost focus (another tab or app);
  decide in your own rules what it means.

### Exam rules and the integrity log

Every exam keeps an **integrity log** in `examReport.integrity`: each event with its reason, when it happened
(milliseconds after the start) and, for departures, how long the candidate was away. Never any content: a paste
is logged with its length, not its text.

```ts
await mountExam(host, config, {
  questions,
  integrity: { requireFullscreen: true, blockPaste: true, maxViolations: 3 },
  onViolation: (type, count) => console.log(type, count),
});
// examReport.integrity → { violations: 3, counts: { 'tab-hidden': 2, paste: 1, 'typing-burst': 1 },
//                          events: [{ type: 'tab-hidden', at: 41200, ms: 5300 }, …] }
```

| Event | Kind | Detected when |
| --- | --- | --- |
| `tab-hidden` | rule break | the exam tab is hidden (another tab), with how long |
| `window-blur` | rule break | another window or app is used for more than a moment, with how long |
| `fullscreen-exit` | rule break | the candidate leaves full screen (`requireFullscreen`, asked for on the first interaction) |
| `paste` | rule break | text is pasted into an answer (blocked with `blockPaste`) |
| `typing-burst` | signal | 40+ characters appear in an open answer at once (an auto-typer, or pasting another way) |
| `resize` | signal | the window becomes much narrower than the screen (for example, side by side with a chatbot) |
| `extended-display` | signal | a second screen is connected (Chromium only) |
| `devtools-shortcut`, `print`, `context-menu` | signal | developer-tool or print shortcuts, printing, right-click |

Rule breaks show the candidate a warning ("You left the exam tab. 2 of 3 allowed."; turn off with `warn: false`)
and count towards `maxViolations`, which submits the answers and locks the exam (`endedBy: 'violations'`).

**What browsers can't detect:** screenshots, a phone or second device, someone in the room, or a chatbot used on
another device. Treat the log as signals for your own rules, never as proof on its own.

`exam.remainingMs`, `exam.marked`, `exam.focusLost`, `exam.violations`, `exam.integrity` and `exam.handle` (the
usual form handle) are available from code. The core gained `allowBack`, a `header` slot, `form.lock()` and `form.submit({ skipValidation })` for this.
