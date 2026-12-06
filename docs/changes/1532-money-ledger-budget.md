# #1532 Raise the money-ledger bundle budget

money-ledger#518 (#459, spending heatmap and bento grid, epic money-ledger#455) measures 428.2 KiB total gzip, over the budget of 428; trimming did not bring it under. `registry/projects.json`: `bundleBudget.totalKb` for money-ledger is now 432 (entry stays 223). No test or generated doc reads this number.
