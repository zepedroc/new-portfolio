# Portfolio Roadmap

## Next Steps

- A domain of the site's own

# Problems

- The years of most skills that the chat assistant is told (`src/lib/about-jose.ts`) are fixed numbers: only JavaScript, React, CSS, TypeScript and Laravel are counted from a date
- What the pull requests merged into Left to Solve are about ("graphs, integer sequences, groups and geometry", in `src/data/side-missions.ts`) is written by hand, though their number is counted on GitHub
- The `GITHUB_TOKEN` that count is asked with has no end date, but it can be revoked. The count is then asked without a key, which GitHub may refuse to Vercel's shared addresses: if the number stops moving on the published site, the token needs to be made again

# Future Improvements

- Tests of what a visitor does on a page: the chat, the contact form, the clips. The ones there are open the five pages and turn them (`tests/pages.spec.ts`)
