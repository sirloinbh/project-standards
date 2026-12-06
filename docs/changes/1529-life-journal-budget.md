# #1529 Raise the life-journal bundle budget

life-journal#374 (bucket list chips, scroll shadows and a floating add button, epic life-journal#332) measures 169.1 KiB entry and 233.4 KiB total gzip, over the total budget of 233. `registry/projects.json`: `bundleBudget` for life-journal is now `entryKb: 186, totalKb: 257` (measured plus 10%, as in #1448 and #1464; the old entry budget of 231 was far above the measured size). No test or generated doc reads these two numbers.
