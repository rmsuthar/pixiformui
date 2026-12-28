# create-pixiformui

Start a [PixiFormUI](https://pixiformui.lets.gen.in) app: a demo sign-up form and a secure Node server.

```sh
npm create pixiformui@latest my-app
npm create pixiformui@latest my-app -- --template react
npm create pixiformui@latest my-app -- --template vue
npm create pixiformui@latest my-app -- --template svelte
npm create pixiformui@latest my-app -- --template next
```

Works with pnpm, Yarn, and Bun too (`pnpm create pixiformui my-app`, `yarn create pixiformui my-app`,
`bun create pixiformui my-app`) — the CLI detects the package manager and prints the matching next commands.

Templates: `vanilla` (TypeScript + Vite), `react` (React 19 + TypeScript + Vite), `vue` (Vue 3 + TypeScript + Vite),
`svelte` (Svelte 5 + TypeScript + Vite), and `next` (Next.js 16 App Router with server-side rendering: the page and a
placeholder for the form render on the server).

Each starter includes conditional fields, a hidden field, encrypted passwords (`PFE1`), invisible proof-of-work, a
human check, duplicate-submission protection, a dependency-free server sharing the same validation rules as the
browser, and `.claude/skills/pixiformui/` for AI coding assistants.

- [Cookbook](https://pixiformui.lets.gen.in/docs/cookbook/) · [Migration guides](https://pixiformui.lets.gen.in/docs/migrations/) · [Docs](https://pixiformui.lets.gen.in/docs/)

Rather not run a server at all? [PixiForm Cloud](https://cloud.pixiformui.lets.gen.in/) hosts the backend: end-to-end
encrypted submissions, webhooks and alerts, with a free plan. Help and enterprise: ravindra.suthar@me.com.
