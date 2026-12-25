# Reviewing changes

The local packet has a public [GitHub remote](https://github.com/Brigoliboon/single-grain-004). Publishing files requires separate approval. Check the repository root before staging anything. The VM home directory belongs to a separate Git repository.

```sh
git rev-parse --show-toplevel
git status -sb
git diff --stat
```

Once the owner establishes a base branch, start one independent branch per approved change from main. Examples include `docs/M3-design` and `test/M2-retries`. Use short conventional commit subjects such as `docs: explain retry handling`.

Include the milestone, requirement IDs, relevant diff, test evidence and unresolved assumptions in each review. Update the milestone log in the same change. Boon reviews and merges. Branch protection and hosted checks remain unconfigured.
