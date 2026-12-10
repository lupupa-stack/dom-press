# DOM Press SEO and Discoverability Plan

Make DOM Press easier to find through GitHub, npm, and web search, and help visitors understand when to use it. Complete the repository and package basics first, then add documentation, examples, and promotion. These tasks do not guarantee search rankings.

Before finalizing names and public URLs, resolve the brand, npm scope, and package boundaries in the [library and ecosystem plan](./library-and-ecosystem.md).

## 1. Define the project description

- [ ] Use a consistent English description across GitHub, npm, and documentation.
- [ ] Start with: “Reactive DOM library for TypeScript, powered by RxJS. Build interfaces without JSX or a virtual DOM.”
- [ ] Describe the intended audience and practical use cases.
- [ ] Use relevant terms naturally: TypeScript, RxJS, reactive DOM, declarative UI.
- [ ] Support performance and bundle size claims with reproducible measurements before publishing them.

## 2. Configure the GitHub repository

- [ ] Publish the repository with public visibility.
- [ ] Set the About description using the agreed project description.
- [ ] Add relevant Topics: `typescript`, `javascript`, `rxjs`, `dom`, `reactive-programming`, `frontend`, `ui-library`.
- [ ] Set the About website link to documentation or a working demo when available.
- [ ] Enable Issues so users can report problems.
- [ ] Add a social preview image for shared links; treat it as presentation rather than a search ranking guarantee.

## 3. Improve the README

- [ ] Introduce the project and its purpose in the opening paragraph.
- [ ] Add a short reactive example that demonstrates the benefit of RxJS integration.
- [ ] Include installation instructions and a complete quick start.
- [ ] Link to a working demo and documentation when available.
- [ ] Explain reactive text, events, keyed lists, conditional branches, styles, and translations with examples.
- [ ] Explain cleanup and unmounting.
- [ ] Describe suitable use cases and tradeoffs without unsupported comparisons.
- [ ] Keep development status and known limitations visible and accurate.
- [ ] Add links to npm, Issues, releases, and the license when their destinations exist.
- [ ] Keep English as the primary documentation language; link translations separately if added.

## 4. Complete npm metadata

- [ ] Confirm the package name is available before the first publication.
- [ ] Review `description` for consistency with the repository.
- [ ] Add relevant `keywords`, starting with `dom`, `rxjs`, `typescript`, `reactive`, and `ui`.
- [ ] Set `repository` to the actual GitHub Git URL.
- [ ] Set `homepage` to documentation, or the repository README until a documentation site exists.
- [ ] Set `bugs.url` to the repository Issues page. This field tells users where to report bugs.
- [ ] Verify the existing `author` and `license` values.
- [ ] Run `npm pack --dry-run` and review package contents before publishing.
- [ ] After publication, check that the npm page displays the README and working project links.

## 5. Add documentation and demos

- [ ] Create a runnable example such as a reactive counter or filtered list.
- [ ] Provide a link users can open without cloning the repository.
- [ ] Add guides for installation, core concepts, API usage, and common patterns.
- [ ] Create a documentation site when the material outgrows the README.
- [ ] Give documentation pages clear, unique titles, descriptions, headings, and readable URLs.
- [ ] Make documentation text available in rendered HTML and use crawlable links between pages.
- [ ] Choose one canonical documentation URL and redirect duplicate versions where applicable.
- [ ] Ensure public documentation pages are accessible to crawlers and are not accidentally marked `noindex`.
- [ ] Add a sitemap and register the documentation site with Google Search Console when ownership verification is possible.
- [ ] Check mobile readability, loading performance, and broken links.

## 6. Keep releases and support useful

- [ ] Tag published versions and create GitHub Releases with meaningful release notes.
- [ ] Document breaking changes and migration steps.
- [ ] Add issue templates for bug reports and feature requests.
- [ ] Add contribution instructions when accepting outside contributions.
- [ ] Keep examples and documentation aligned with the published version.

## 7. Introduce the library to relevant communities

- [ ] Write a practical tutorial showing a real problem solved with DOM Press.
- [ ] Share the tutorial and demo in relevant RxJS, TypeScript, and frontend communities, following their rules.
- [ ] Explain project maturity and limitations in announcements.
- [ ] Consider relevant curated lists once the project meets their submission criteria.
- [ ] Use feedback to improve documentation and examples; avoid keyword stuffing, purchased stars, and unsolicited promotional posts.

## 8. Review results

- [ ] Record initial GitHub traffic and referral sources when available.
- [ ] Track npm downloads as an approximate usage signal, accounting for automated downloads.
- [ ] Review search impressions, queries, and indexing in Search Console after launching the documentation site.
- [ ] Review results after four to six weeks and prioritize improvements based on actual visitor questions and discovery paths.

## Initial completion criteria

- [ ] GitHub About, Topics, and project links are complete.
- [ ] README includes a reactive quick start and accurately explains project status.
- [ ] npm metadata contains real URLs without placeholders.
- [ ] A working demo is linked from the README.
- [ ] Published package and repository link to each other.

## References

- [GitHub repository search](https://docs.github.com/en/search-github/searching-on-github/searching-for-repositories)
- [GitHub repository Topics](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)
