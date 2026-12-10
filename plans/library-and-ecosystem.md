# DOM Press Library and Ecosystem Plan

Decide the shared identity of the future library family and define what belongs in DOM Press before the first npm publication. The items below are decisions to make, not approved additions to the API.

## Brand and npm scope

- [ ] Choose a shared brand for the library family.
- [ ] Check the preferred name on GitHub and npm separately.
- [ ] Decide whether to publish DOM Press as `dom-press` or `@brand/dom-press` before the first release.
- [ ] Create a GitHub organization and an npm organization if the shared brand is adopted.
- [ ] Choose free organization plans for public repositories and public npm packages.
- [ ] Record the final organization names, npm scope, package name, and repository URL.
- [ ] Update package metadata, installation examples, and imports to match the decision.

## Family structure

- [ ] List the proposed libraries and the specific problem each one solves.
- [ ] Keep a separate repository for each independent library, as intended.
- [ ] Decide which libraries depend on each other and which work independently.
- [ ] Define a consistent naming convention under the shared brand.
- [ ] Plan independent versions and releases for independent libraries.
- [ ] Decide where the family overview, shared website, and documentation will live.
- [ ] Link this decision to the [SEO and discoverability plan](./seo.md) before configuring public metadata.

## DOM Press purpose and boundaries

- [ ] Describe the intended users and the primary problems DOM Press solves.
- [ ] Define the minimum useful feature set for the first public release.
- [ ] Review the existing DOM API: element creation, reactive text, properties, attributes, events, keyed lists, and conditional rendering.
- [ ] Define mounting, unmounting, refs, subscription ownership, cleanup, and error handling guarantees.
- [ ] Decide which APIs are public and which remain implementation details.
- [ ] Decide whether styles and translations remain optional entry points in this package or become separate libraries. They currently ship as `dom-press/styles` and `dom-press/translations`.
- [ ] Decide whether routing, forms, shared state, and other higher-level features belong in future libraries or outside the project's scope.
- [ ] Record explicit non-goals to keep the initial library focused.

## Compatibility and release readiness

- [ ] Define supported browsers, TypeScript versions, and RxJS versions.
- [ ] Decide whether RxJS remains a regular dependency or becomes a peer dependency, including behavior when an application has multiple RxJS copies.
- [ ] Decide whether server rendering and hydration are supported, deferred, or outside the scope.
- [ ] Review the known limitations in the README and classify each as a release blocker, documented limitation, or future task.
- [ ] Identify meaningful tests for the agreed behavior, especially cleanup, reactive updates, keyed lists, and error handling.
- [ ] Document each public feature with a runnable example.
- [ ] Define what API stability is required before releasing `1.0.0`.

## Decision record

For each resolved item, record the chosen approach and a short reason here. Move concrete implementation work into focused plans once the library boundaries are agreed.

| Decision | Chosen approach | Reason |
| --- | --- | --- |
| Shared brand | Pending | |
| GitHub organization | Pending | |
| npm scope and package name | Pending | |
| First release feature set | Pending | |
| Styles and translations packaging | Pending | |
| Supported environments | Pending | |
