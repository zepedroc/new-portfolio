// A stylesheet is imported for what it does to the page and exports nothing. TypeScript 6 checks
// that such an import leads somewhere, and Next only describes the `*.module.css` kind.
declare module '*.css';
