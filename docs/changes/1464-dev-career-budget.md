# #1464 Reset the dev-career-portfolio bundle budget

dev-career-portfolio#383 loads 28 screens lazily (sirloinbh/dev-career-portfolio#357). The entry chunk drops from 215.5 to 168.9 KiB gzip; the JavaScript total rises from 217.5 to 245.8 KiB because 47 small chunks compress worse than one file, which is over the old total budget of 240.

`registry/projects.json`: `bundleBudget` for dev-career-portfolio is now `entryKb: 186, totalKb: 271` (measured plus 10%, as in #1448). No test or generated doc reads these two numbers.
