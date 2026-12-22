<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- All app data goes through `src/lib/store.tsx` backed by mock seeds in `src/mocks/` — swap the store implementation for a real backend/Solana program without touching pages.
- Form/query validation schemas live in `src/lib/validation.ts` and are applied both in forms and in store mutations, so a future server function can reuse them.
